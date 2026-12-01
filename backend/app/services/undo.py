"""Undo for deletes (#118): every user-facing delete keeps what it removed for a short while, so the
"Deleted X · Undo" toast can put it back exactly, ids included (note embeds, wikilinks and layouts
point at ids).

`delete_with_undo` reads every row the delete could touch before deleting, through Core: the deleted
objects' own rows, then, table by table in dependency order, every row with a foreign key pointing at a
row already read. That covers ORM cascades, DB-only cascades (`module_links`, `quick_todos`,
`calendar_feed_links`, the link tables) and `SET NULL` (a topic's flashcards). After the ORM delete
flushes, the same rows are read again by primary key: the ones gone are kept to re-insert, the ones
changed keep their old values. Removed Attachments' files are copied aside before the commit (the
session hooks in `app/models/attachment.py` then delete the originals as usual).

Each undo lives in `<undo_dir>/<token>/` (`snapshot.json` plus `files/<file_path>`), outside the upload
folder so backups never include it, and is purged after `UNDO_TTL_SECONDS`.
"""

import json
import shutil
import time
import uuid
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from sqlalchemy import Table, or_, select, tuple_, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

import app.models  # noqa: F401  (registers every table on Base.metadata)
from app.core.config import settings
from app.core.database import Base
from app.services.row_codec import decode_row, encode_row

# The toast shows for about 8 s; this leaves room for a slow click, then the undo is gone.
UNDO_TTL_SECONDS = 120

_SNAPSHOT = "snapshot.json"
_FILES = "files"


class UndoNotFoundError(Exception):
    """No undo for this token: never existed, already used, or expired."""


class UndoConflictError(Exception):
    """The rows can't go back, e.g. something they belonged to was deleted since. The message is shown as-is."""


Key = tuple[Any, ...]
Row = dict[str, Any]
RowsByTable = dict[str, list[Row]]


def _key(table: Table, row: Row) -> Key:
    return tuple(row[c.name] for c in table.primary_key.columns)


def _by_key(db: Session, table: Table, keys: list[Key]) -> dict[Key, Row]:
    pk = list(table.primary_key.columns)
    if not keys:
        return {}
    where = pk[0].in_([k[0] for k in keys]) if len(pk) == 1 else tuple_(*pk).in_(keys)
    return {_key(table, dict(r)): dict(r) for r in db.execute(select(table).where(where)).mappings()}


# Columns some foreign key points at, by table (in practice each table's `id`).
_REFERENCED_COLUMNS: dict[str, set[str]] = {}
for _table in Base.metadata.sorted_tables:
    for _fk in _table.foreign_keys:
        _REFERENCED_COLUMNS.setdefault(_fk.column.table.name, set()).add(_fk.column.name)


def _rows_touched_by(db: Session, root: Table, root_keys: list[Key]) -> dict[str, dict[Key, Row]]:
    """Every row the delete of `root_keys` could remove or change, by table, read before anything changes."""
    touched: dict[str, dict[Key, Row]] = {root.name: _by_key(db, root, root_keys)}
    # Values of each referenced column among the rows read so far, e.g. {"modules": {"id": {3}}}.
    referenced: dict[str, dict[str, set[Any]]] = {}

    def note(table: Table, rows: dict[Key, Row]) -> None:
        cols = referenced.setdefault(table.name, {})
        for name in _REFERENCED_COLUMNS.get(table.name, ()):
            cols.setdefault(name, set()).update(row[name] for row in rows.values())

    note(root, touched[root.name])
    # sorted_tables puts every table after the tables it references, so one pass reaches every dependant.
    for table in Base.metadata.sorted_tables:
        if table is root:
            continue
        conditions = []
        for fk in table.foreign_keys:
            values = referenced.get(fk.column.table.name, {}).get(fk.column.name)
            if values:
                conditions.append(fk.parent.in_(values))
        if not conditions:
            continue
        rows = {_key(table, dict(r)): dict(r) for r in db.execute(select(table).where(or_(*conditions))).mappings()}
        if rows:
            touched[table.name] = rows
            note(table, rows)
    return touched


def _diff(db: Session, before: dict[str, dict[Key, Row]]) -> tuple[RowsByTable, RowsByTable]:
    """Compares `before` with the database now: (rows gone, old values of rows changed). A changed row
    keeps its primary key plus the columns that changed (e.g. a flashcard's submodule_id)."""
    removed: RowsByTable = {}
    changed: RowsByTable = {}
    for name, rows in before.items():
        table = Base.metadata.tables[name]
        after = _by_key(db, table, list(rows))
        for key, old in rows.items():
            new = after.get(key)
            if new is None:
                removed.setdefault(name, []).append(old)
            elif new != old:
                diff = {c.name: old[c.name] for c in table.primary_key.columns}
                diff.update({col: value for col, value in old.items() if new[col] != value})
                changed.setdefault(name, []).append(diff)
    return removed, changed


def _copy_attachment_files(attachments: list[Row], src_root: Path, dst_root: Path, copied: list[Path]) -> None:
    """Copies each attachment's file (by its `file_path`) from `src_root` to `dst_root`, adding each copy to
    `copied` as it's made, so a copy that fails partway still leaves the earlier ones to clean up."""
    for row in attachments:
        source = src_root / row["file_path"]
        if source.is_file():
            dest = dst_root / row["file_path"]
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, dest)
            copied.append(dest)


def purge_expired() -> None:
    """Delete undo folders older than `UNDO_TTL_SECONDS`."""
    undo_dir = Path(settings.undo_dir)
    if not undo_dir.is_dir():
        return
    now = time.time()
    for folder in undo_dir.iterdir():
        try:
            if folder.is_dir() and now - folder.stat().st_mtime > UNDO_TTL_SECONDS:
                shutil.rmtree(folder, ignore_errors=True)
        except OSError:
            pass


def delete_with_undo(db: Session, objs: Sequence[Any]) -> str:
    """Delete `objs`, all from one table, through the ORM (so their cascades and file hooks run), commit,
    and return one token that undoes the lot."""
    purge_expired()
    tables = {obj.__table__ for obj in objs}
    if len(tables) != 1:
        raise ValueError("delete_with_undo needs at least one object, all from one table")
    table: Table = tables.pop()
    keys = [tuple(getattr(obj, c.key) for c in obj.__mapper__.primary_key) for obj in objs]
    before = _rows_touched_by(db, table, keys)

    for obj in objs:
        db.delete(obj)
    db.flush()
    removed, changed = _diff(db, before)

    token = uuid.uuid4().hex
    folder = Path(settings.undo_dir) / token
    try:
        folder.mkdir(parents=True)
        # Inside `folder`, which goes as a whole if anything fails.
        _copy_attachment_files(removed.get("attachments", []), Path(settings.upload_dir), folder / _FILES, [])
        snapshot = {
            "removed": {name: [encode_row(r) for r in rows] for name, rows in removed.items()},
            "changed": {name: [encode_row(r) for r in rows] for name, rows in changed.items()},
        }
        (folder / _SNAPSHOT).write_text(json.dumps(snapshot))
        db.commit()
    except BaseException:
        db.rollback()
        shutil.rmtree(folder, ignore_errors=True)
        raise
    return token


def undo_delete(db: Session, token: str) -> None:
    """Put back everything one delete removed or changed. The token is used up on success."""
    purge_expired()
    if not token.isalnum():
        raise UndoNotFoundError
    folder = Path(settings.undo_dir) / token
    try:
        snapshot = json.loads((folder / _SNAPSHOT).read_text())
    except (OSError, ValueError) as exc:
        raise UndoNotFoundError from exc

    removed: RowsByTable = snapshot["removed"]
    restored_files: list[Path] = []
    try:
        # Parents before children, so foreign keys hold as rows go in.
        for table in Base.metadata.sorted_tables:
            if rows := removed.get(table.name):
                db.execute(table.insert(), [decode_row(table, r) for r in rows])
        for name, rows in snapshot["changed"].items():
            table = Base.metadata.tables[name]
            pk = list(table.primary_key.columns)
            pk_names = {c.name for c in pk}
            for raw in rows:
                row = decode_row(table, raw)
                values = {k: v for k, v in row.items() if k not in pk_names}
                db.execute(update(table).where(*(c == row[c.name] for c in pk)).values(values))
        _copy_attachment_files(removed.get("attachments", []), folder / _FILES, Path(settings.upload_dir), restored_files)
        db.commit()
    except BaseException as exc:
        db.rollback()
        for path in restored_files:
            path.unlink(missing_ok=True)
        if isinstance(exc, IntegrityError):
            raise UndoConflictError("Couldn't undo: something it belonged to has changed since.") from exc
        raise
    shutil.rmtree(folder, ignore_errors=True)

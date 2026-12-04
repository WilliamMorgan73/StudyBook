"""Full backups: every table plus the upload folder, in one zip that any supported database can restore.

Layout of a backup zip:

- `manifest.json`: `format`, `format_version`, `alembic_revision` (the schema the rows were written in),
  `created_at` (UTC), per-table row `counts`, and `app_version` (the desktop app's version) when known.
- `tables/<table>.json`: a list of row objects per table in `Base.metadata`, link tables included.
- `uploads/<path>`: the whole upload folder, at paths relative to it. `attachments.file_path` is stored
  relative to the upload folder too, and rebuilt against the restoring install's folder.

Restore replaces everything: rows keep their original ids, since note embeds point at `/uploads/...` URLs
and layouts hold ids. The saved AI API keys are never written to a backup, and a restore keeps the
current install's. Everything goes through SQLAlchemy Core (not the ORM), so the Attachment session hooks
that delete files never fire.
"""

import json
import shutil
import uuid
import zipfile
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path, PurePosixPath
from typing import Any

from alembic.script import ScriptDirectory
from sqlalchemy import Table, inspect, select
from sqlalchemy.orm import Session

import app.models  # noqa: F401  (registers every table on Base.metadata)
from app.core.config import settings
from app.core.database import Base
from app.models.year import DEFAULT_YEAR_NAME
from app.services.row_codec import RowDecodeError, decode_row, encode_row

FORMAT = "studybook-backup"
FORMAT_VERSION = 1

# Never written to a backup; a restore keeps the current install's values.
SECRET_COLUMNS: dict[str, tuple[str, ...]] = {"app_settings": ("anthropic_api_key", "gemini_api_key")}

_ALEMBIC_DIR = Path(__file__).resolve().parents[2] / "alembic"


class BackupError(Exception):
    """A backup that can't be restored; the message is shown to the student as-is."""


@dataclass
class ParsedBackup:
    """A validated backup, decoded and ready to restore."""

    zip_path: Path
    created_at: str
    alembic_revision: str
    rows: dict[str, list[dict[str, Any]]]  # table name -> decoded rows, every known table present
    upload_files: list[str]  # zip member names under uploads/

    @property
    def counts(self) -> dict[str, int]:
        return {name: len(rows) for name, rows in self.rows.items()}


def _tables() -> list[Table]:
    return list(Base.metadata.sorted_tables)


def _script_directory() -> ScriptDirectory:
    return ScriptDirectory(str(_ALEMBIC_DIR))


def current_revision() -> str:
    head = _script_directory().get_current_head()
    assert head is not None
    return head


# --- decoding --------------------------------------------------------------------------------------------


def _decode_backup_row(table: Table, row: Any, *, drop_unknown: bool) -> dict[str, Any]:
    """A backup row decoded for `table`, without its secret columns (a restore keeps the current ones)."""
    if isinstance(row, dict):
        secrets = SECRET_COLUMNS.get(table.name, ())
        row = {name: value for name, value in row.items() if name not in secrets}
    try:
        return decode_row(table, row, drop_unknown=drop_unknown)
    except RowDecodeError as exc:
        raise BackupError(f"The backup is damaged: {exc}.") from exc


# --- writing ---------------------------------------------------------------------------------------------


def write_backup(db: Session, out_path: Path, *, upload_dir: Path, revision: str | None = None) -> dict[str, Any]:
    """Write a backup of the whole database and upload folder to `out_path`; returns the manifest.

    `revision` is the schema the database is actually at, when that isn't the code's head (the
    automatic backup taken just before an upgrade): only the tables and columns that exist are read,
    and a restore fills in the rest as it would for any older backup.
    """
    upload_root = upload_dir.resolve()
    inspector = inspect(db.connection())
    counts: dict[str, int] = {}
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for table in _tables():
            if not inspector.has_table(table.name):
                continue
            existing = {column["name"] for column in inspector.get_columns(table.name)}
            secrets = SECRET_COLUMNS.get(table.name, ())
            columns = [column for column in table.columns if column.name in existing and column.name not in secrets]
            rows = []
            for row in db.execute(select(*columns)).mappings():
                encoded = encode_row(dict(row))
                if table.name == "attachments":
                    encoded["file_path"] = _relative_upload_path(encoded["file_path"], upload_root)
                rows.append(encoded)
            counts[table.name] = len(rows)
            zf.writestr(f"tables/{table.name}.json", json.dumps(rows, ensure_ascii=False))

        if upload_root.is_dir():
            for path in sorted(upload_root.rglob("*")):
                if path.is_file():
                    zf.write(path, f"uploads/{path.relative_to(upload_root).as_posix()}")

        manifest = {
            "format": FORMAT,
            "format_version": FORMAT_VERSION,
            "alembic_revision": revision or current_revision(),
            "created_at": datetime.now(UTC).isoformat(),
            "counts": counts,
        }
        if settings.app_version:
            manifest["app_version"] = settings.app_version
        zf.writestr("manifest.json", json.dumps(manifest, indent=2))
    return manifest


PARTIAL_SUFFIX = ".partial"


def write_backup_atomically(
    db: Session, out_path: Path, *, upload_dir: Path, revision: str | None = None
) -> dict[str, Any]:
    """`write_backup` under a `.partial` name, renamed to `out_path` once complete, so a backup cut short
    (the app closed or crashed mid-write) never looks like a real one."""
    partial = out_path.with_name(out_path.name + PARTIAL_SUFFIX)
    try:
        manifest = write_backup(db, partial, upload_dir=upload_dir, revision=revision)
        partial.replace(out_path)
    finally:
        partial.unlink(missing_ok=True)
    return manifest


def read_manifest(path: Path) -> dict[str, Any] | None:
    """A backup zip's manifest, or None when it can't be read."""
    try:
        with zipfile.ZipFile(path) as zf:
            manifest = json.loads(zf.read("manifest.json"))
    except (OSError, KeyError, ValueError, zipfile.BadZipFile):
        return None
    return manifest if isinstance(manifest, dict) else None


def _relative_upload_path(file_path: str, upload_root: Path) -> str:
    """Before revision `c3d9e5a1b7f2`, `file_path` included the upload folder (`uploads/submodules/...`); the
    automatic pre-upgrade backup still sees those. Current paths are already relative and kept as-is."""
    resolved = Path(file_path).resolve()
    return resolved.relative_to(upload_root).as_posix() if resolved.is_relative_to(upload_root) else file_path


# --- reading ---------------------------------------------------------------------------------------------


def _safe_member(name: str) -> bool:
    path = PurePosixPath(name)
    return (
        not path.is_absolute()
        and ".." not in path.parts
        and "\\" not in name
        and (name == "manifest.json" or path.parts[0] in ("tables", "uploads"))
    )


def read_backup(zip_path: Path) -> ParsedBackup:
    """Open and fully validate a backup without touching the database or the upload folder."""
    if not zipfile.is_zipfile(zip_path):
        raise BackupError("That file isn't a StudyBook backup.")
    with zipfile.ZipFile(zip_path) as zf:
        names = [info.filename for info in zf.infolist() if not info.is_dir()]
        if "manifest.json" not in names:
            raise BackupError("That file isn't a StudyBook backup.")
        if bad := next((name for name in names if not _safe_member(name)), None):
            raise BackupError(f"The backup contains an unexpected file ({bad}).")

        try:
            manifest = json.loads(zf.read("manifest.json"))
        except ValueError as exc:
            raise BackupError("The backup is damaged: its manifest can't be read.") from exc
        if not isinstance(manifest, dict) or manifest.get("format") != FORMAT:
            raise BackupError("That file isn't a StudyBook backup.")
        version = manifest.get("format_version")
        if not isinstance(version, int) or version > FORMAT_VERSION:
            raise BackupError("This backup was made by a newer version of StudyBook. Update StudyBook first.")

        revision = manifest.get("alembic_revision")
        script = _script_directory()
        known = {rev.revision for rev in script.walk_revisions()}
        if revision not in known:
            raise BackupError("This backup was made by a newer version of StudyBook. Update StudyBook first.")
        # A backup from an older schema may hold tables and columns that have since been dropped.
        older = revision != script.get_current_head()

        tables = {table.name: table for table in _tables()}
        rows: dict[str, list[dict[str, Any]]] = {name: [] for name in tables}
        raw_settings: list[Any] = []
        for name in names:
            if not name.startswith("tables/"):
                continue
            table_name = PurePosixPath(name).stem
            if not name.endswith(".json") or table_name not in tables:
                if older:
                    continue
                raise BackupError(f"The backup contains an unexpected file ({name}).")
            try:
                raw = json.loads(zf.read(name))
            except ValueError as exc:
                raise BackupError(f"The backup is damaged: {name} can't be read.") from exc
            if not isinstance(raw, list):
                raise BackupError(f"The backup is damaged: {name} isn't a list of rows.")
            table = tables[table_name]
            if table_name == "app_settings":
                raw_settings = raw
            rows[table_name] = [_decode_backup_row(table, row, drop_unknown=older) for row in raw]

        if not rows["years"]:
            _add_first_year(rows, raw_settings)

        for attachment in rows["attachments"]:
            file_path = attachment.get("file_path")
            if not isinstance(file_path, str) or not _safe_member(f"uploads/{file_path}"):
                raise BackupError("The backup is damaged: an attachment points outside the upload folder.")

        return ParsedBackup(
            zip_path=zip_path,
            created_at=str(manifest.get("created_at", "")),
            alembic_revision=revision,
            rows=rows,
            upload_files=[name for name in names if name.startswith("uploads/")],
        )


def _add_first_year(rows: dict[str, list[dict[str, Any]]], raw_settings: list[Any]) -> None:
    """A backup from before years (#101) has none: give it the "Year 1" the `a1f4c7e9d3b5` migration
    would have made, holding every module, with the old `app_settings.max_credits` as its credit cap.
    That column no longer exists, so it's read from the raw settings rows (decoding dropped it)."""
    old = raw_settings[0] if raw_settings and isinstance(raw_settings[0], dict) else {}
    cap = old.get("max_credits")
    rows["years"] = [{"id": 1, "name": DEFAULT_YEAR_NAME, "position": 0, "credit_cap": cap if isinstance(cap, int) else None}]
    for module in rows["modules"]:
        module["year_id"] = 1
    for settings_row in rows["app_settings"]:
        settings_row["current_year_id"] = 1


# --- restoring -------------------------------------------------------------------------------------------


def restore_backup(db: Session, backup: ParsedBackup, *, upload_dir: Path) -> None:
    """Replace every row and the whole upload folder with the backup's.

    The new files are unpacked to a staging folder first, and swapped in only after the database commit,
    so a failure at any point before that leaves both the database and the files as they were.
    """
    root = upload_dir.resolve()
    staging = root.parent / f".{root.name}-restore-{uuid.uuid4().hex}"
    try:
        _unpack_uploads(backup, staging)
        _replace_rows(db, backup, upload_dir)
        db.commit()
    except Exception:
        db.rollback()
        shutil.rmtree(staging, ignore_errors=True)
        raise

    old = root.parent / f".{root.name}-old-{uuid.uuid4().hex}"
    if root.exists():
        root.rename(old)
    staging.rename(root)
    shutil.rmtree(old, ignore_errors=True)


def _unpack_uploads(backup: ParsedBackup, staging: Path) -> None:
    staging.mkdir(parents=True)
    with zipfile.ZipFile(backup.zip_path) as zf:
        for name in backup.upload_files:
            dest = staging / PurePosixPath(name).relative_to("uploads")
            dest.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(name) as src, dest.open("wb") as out:
                shutil.copyfileobj(src, out)


def _replace_rows(db: Session, backup: ParsedBackup, upload_dir: Path) -> None:
    tables = _tables()
    kept_secrets = _current_secrets(db)

    for table in reversed(tables):
        db.execute(table.delete())
    for table in tables:
        rows = backup.rows[table.name]
        if rows:
            db.execute(table.insert(), rows)

    settings_table = Base.metadata.tables["app_settings"]
    if any(kept_secrets.values()):
        if backup.rows["app_settings"]:
            db.execute(settings_table.update().values(**kept_secrets))
        else:
            db.execute(settings_table.insert().values(id=1, **kept_secrets))


def _current_secrets(db: Session) -> dict[str, Any]:
    table = Base.metadata.tables["app_settings"]
    columns = SECRET_COLUMNS["app_settings"]
    row = db.execute(select(*(table.c[name] for name in columns)).limit(1)).first()
    return dict(zip(columns, row, strict=True)) if row else {name: None for name in columns}


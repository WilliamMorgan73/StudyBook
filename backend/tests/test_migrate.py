"""Schema setup at startup, against throwaway SQLite files (never the dev database): a new database gets
the models' schema stamped at the Alembic head, an up-to-date one is left alone, and an older one is
backed up before it's upgraded."""

import json
import os
import shutil
import time
import zipfile
from pathlib import Path

import pytest
from alembic.script import ScriptDirectory
from sqlalchemy import Column, Integer, MetaData, Table, inspect, text
from sqlalchemy.orm import Session

import app.models  # noqa: F401  (registers every table)
from alembic import command
from app.core import migrate
from app.core.config import Settings, settings
from app.core.database import Base, create_sqlite_engine
from app.models import Module
from app.services import backup as backup_service
from app.services.backup import current_revision


@pytest.fixture
def data_dir(tmp_path, monkeypatch) -> Path:
    monkeypatch.setattr(settings, "upload_dir", str(tmp_path / "uploads"))
    monkeypatch.setattr(settings, "backup_dir", str(tmp_path / "backups"))
    return tmp_path


def version(engine) -> str | None:
    with engine.connect() as connection:
        return connection.execute(text("SELECT version_num FROM alembic_version")).scalar()


def test_new_database_gets_every_table_at_the_head(data_dir):
    engine = create_sqlite_engine(f"sqlite:///{data_dir / 'studybook.db'}")

    migrate.ensure_schema(engine)

    tables = set(inspect(engine).get_table_names())
    assert {table.name for table in Base.metadata.sorted_tables} <= tables
    assert version(engine) == current_revision()
    with Session(engine) as db:  # server defaults work on SQLite
        db.add(Module(name="Algorithms"))
        db.commit()
        assert db.query(Module).one().created_at is not None


def test_up_to_date_database_is_left_alone(data_dir, monkeypatch):
    engine = create_sqlite_engine(f"sqlite:///{data_dir / 'studybook.db'}")
    migrate.ensure_schema(engine)
    monkeypatch.setattr(command, "upgrade", lambda *_args: pytest.fail("upgraded an up-to-date database"))

    migrate.ensure_schema(engine)

    assert not (data_dir / "backups").exists()


def test_older_database_is_backed_up_then_upgraded(data_dir, monkeypatch):
    engine = create_sqlite_engine(f"sqlite:///{data_dir / 'studybook.db'}")
    migrate.ensure_schema(engine)
    with Session(engine) as db:
        db.add(Module(id=4, name="Algorithms"))
        db.commit()
    previous = ScriptDirectory.from_config(migrate._alembic_config()).get_revision(current_revision()).down_revision
    with engine.begin() as connection:
        connection.execute(text("UPDATE alembic_version SET version_num = :rev"), {"rev": previous})
    upgrades = []
    monkeypatch.setattr(command, "upgrade", lambda config, target: upgrades.append(target))

    migrate.ensure_schema(engine)

    assert upgrades == ["head"]
    backup = data_dir / "backups" / f"pre-upgrade-{previous}.zip"
    with zipfile.ZipFile(backup) as zf:
        assert json.loads(zf.read("manifest.json"))["alembic_revision"] == previous
        assert json.loads(zf.read("tables/modules.json"))[0]["name"] == "Algorithms"


def test_tables_without_a_version_are_refused(data_dir):
    engine = create_sqlite_engine(f"sqlite:///{data_dir / 'studybook.db'}")
    Base.metadata.create_all(engine)

    with pytest.raises(RuntimeError, match="no Alembic version"):
        migrate.ensure_schema(engine)


def test_paths_default_to_inside_the_data_folder(tmp_path, monkeypatch):
    # conftest pins DATABASE_URL, and magika (via markitdown) copies a developer's `.env` into the
    # environment when it's imported.
    for name in ("DATABASE_URL", "UPLOAD_DIR", "BACKUP_DIR"):
        monkeypatch.delenv(name, raising=False)
    derived = Settings(data_dir=tmp_path, _env_file=None)

    assert derived.database_url == f"sqlite:///{tmp_path / 'studybook.db'}"
    assert derived.upload_dir == str(tmp_path / "uploads")
    assert derived.backup_dir == str(tmp_path / "backups")


def test_upgrade_makes_attachment_paths_relative_to_the_upload_folder(data_dir):
    # A real run of the first SQLite-era migration (c3d9e5a1b7f2), from the revision before it.
    engine = create_sqlite_engine(f"sqlite:///{data_dir / 'studybook.db'}")
    migrate.ensure_schema(engine)
    uploads = Path(settings.upload_dir)
    with engine.begin() as connection:
        connection.execute(text("INSERT INTO modules (id, name, color) VALUES (1, 'Algorithms', '#000000')"))
        connection.execute(text("INSERT INTO submodules (id, module_id, title, content_markdown) VALUES (1, 1, 'Graphs', '')"))
        for id_, path in [(1, str(uploads / "submodules" / "1" / "a.pdf")), (2, "uploads/submodules/1/b.pdf")]:
            connection.execute(
                text(
                    "INSERT INTO attachments (id, submodule_id, kind, filename, file_path) "
                    "VALUES (:id, 1, 'pdf', 'x.pdf', :path)"
                ),
                {"id": id_, "path": path},
            )
        connection.execute(text("UPDATE alembic_version SET version_num = '711f992b2d9e'"))

    # Only up to that revision: the tables were made at the head, so later migrations' columns already exist.
    config = migrate._alembic_config()
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.upgrade(config, "c3d9e5a1b7f2")

    assert version(engine) == "c3d9e5a1b7f2"
    with engine.connect() as connection:
        paths = connection.execute(text("SELECT file_path FROM attachments ORDER BY id")).scalars().all()
    assert paths == ["submodules/1/a.pdf", "submodules/1/b.pdf"]



# Columns added to `modules` and `app_settings` after `e7a3c9d5b2f1`; extend when a later migration adds one.
LATER_COLUMNS = {
    ("modules", "year_id"),  # a1f4c7e9d3b5
    ("app_settings", "current_year_id"),  # a1f4c7e9d3b5
    ("modules", "flashcards_paused"),  # b7d2e4f6a8c1
    ("modules", "dashboard_scroll"),  # 4dc83d475574
    ("app_settings", "dashboard_scroll"),  # 4dc83d475574
    ("app_settings", "default_module_scroll"),  # 4dc83d475574
    ("assignments", "dashboard_layout"),  # c3e8a1f5d9b7
    ("assignments", "dashboard_scroll"),  # c3e8a1f5d9b7
    ("assignments", "word_limit"),  # d4f9b2c6e8a1
    ("app_settings", "check_for_updates"),  # f651ca093e06
}


def _create_schema_before_years(engine) -> MetaData:
    """The schema at `e7a3c9d5b2f1`: today's tables minus `years` and the columns added since
    (`LATER_COLUMNS`), plus `app_settings.max_credits`."""
    old = MetaData()
    for table in Base.metadata.sorted_tables:
        if table.name == "years":
            continue
        if table.name in {name for name, _ in LATER_COLUMNS}:
            columns = [c._copy() for c in table.columns if (table.name, c.name) not in LATER_COLUMNS]
            if table.name == "app_settings":
                columns.append(Column("max_credits", Integer))
            Table(table.name, old, *columns)
        else:
            table.to_metadata(old)
    old.create_all(engine)
    config = migrate._alembic_config()
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.stamp(config, "e7a3c9d5b2f1")
    return old


def test_years_migration_puts_every_module_in_year_1_with_the_old_cap_and_loses_nothing(data_dir):
    """`a1f4c7e9d3b5` adds years without rebuilding `modules` (a rebuild with foreign keys on would
    cascade-delete everything under a module), so the rows hanging off modules must all survive."""
    engine = create_sqlite_engine(f"sqlite:///{data_dir / 'studybook.db'}")
    old = _create_schema_before_years(engine)
    with engine.begin() as connection:
        # Through Core, so the columns' Python-side defaults fill in the rest.
        connection.execute(old.tables["app_settings"].insert().values(id=1, max_credits=120))
        connection.execute(
            text("INSERT INTO modules (id, name, color, created_at) VALUES (4, 'A', '#000', '2026-01-01'),"
                 " (5, 'B', '#000', '2026-01-01')")
        )
        connection.execute(
            text("INSERT INTO submodules (id, module_id, title, content_markdown, created_at, updated_at)"
                 " VALUES (1, 4, 'Groups', '', '2026-01-01', '2026-01-01')")
        )
    counts_before = {t: _count(engine, t) for t in ("modules", "submodules")}

    migrate.ensure_schema(engine)

    assert version(engine) == current_revision()
    assert {t: _count(engine, t) for t in counts_before} == counts_before
    with engine.connect() as connection:
        assert connection.execute(text("SELECT id, name, position, credit_cap, weighting FROM years")).all() == [
            (1, "Year 1", 0, 120, None)
        ]
        assert connection.execute(text("SELECT DISTINCT year_id FROM modules")).scalars().all() == [1]
        assert connection.execute(text("SELECT current_year_id FROM app_settings")).scalar() == 1
        assert "max_credits" not in {c["name"] for c in inspect(connection).get_columns("app_settings")}
    # And back down again (a database that got here by upgrading can).
    config = migrate._alembic_config()
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        command.downgrade(config, "e7a3c9d5b2f1")
    assert {t: _count(engine, t) for t in counts_before} == counts_before
    with engine.connect() as connection:
        assert connection.execute(text("SELECT max_credits FROM app_settings")).scalar() == 120


def _count(engine, table: str) -> int:
    with engine.connect() as connection:
        return connection.execute(text(f"SELECT count(*) FROM {table}")).scalar()


# --- upgrading a real v0.1.0 data folder ---------------------------------------------------------------

V010_FIXTURE = Path(__file__).parent / "fixtures" / "v0.1.0"  # scripts/make_v010_fixture.py
V010_REVISION = "c3d9e5a1b7f2"


def test_a_v010_database_upgrades_to_the_head_and_loses_nothing(data_dir, monkeypatch):
    shutil.copy(V010_FIXTURE / "studybook.db", data_dir / "studybook.db")
    shutil.copytree(V010_FIXTURE / "uploads", data_dir / "uploads")
    monkeypatch.setattr(settings, "app_version", "0.9.0")
    engine = create_sqlite_engine(f"sqlite:///{data_dir / 'studybook.db'}")
    assert version(engine) == V010_REVISION
    with engine.connect() as connection:
        tables = [name for name in inspect(connection).get_table_names() if name != "alembic_version"]
    counts_before = {table: _count(engine, table) for table in tables}

    migrate.ensure_schema(engine)

    assert version(engine) == current_revision()
    assert {table: _count(engine, table) for table in tables} == counts_before
    with engine.connect() as connection:
        rows = lambda sql: connection.execute(text(sql)).all()
        assert rows("SELECT content_markdown FROM submodules WHERE id = 1")[0][0].startswith("# Vectors\n\nSee [[Matrices]]")
        assert rows("SELECT grade_earned, grade_max, status FROM assignments WHERE id = 1") == [(72, 100, "graded")]
        assert rows("SELECT interval_days, repetitions, due_at FROM flashcards WHERE id = 1") == [
            (6, 2, "2026-10-18 09:00:00.000000")
        ]
        assert rows("SELECT file_path FROM attachments") == [("submodules/1/slides.pdf",)]
        assert rows("SELECT name, credit_cap FROM years") == [("Year 1", 120)]
        assert rows("SELECT DISTINCT year_id FROM modules") == [(1,)]
    assert (data_dir / "uploads" / "submodules" / "1" / "slides.pdf").is_file()

    backup = data_dir / "backups" / f"pre-upgrade-{V010_REVISION}.zip"
    with zipfile.ZipFile(backup) as zf:
        manifest = json.loads(zf.read("manifest.json"))
        assert "uploads/submodules/1/slides.pdf" in zf.namelist()
    assert manifest["alembic_revision"] == V010_REVISION
    assert manifest["app_version"] == "0.9.0"
    assert {table: n for table, n in manifest["counts"].items() if table in counts_before} == {
        table: n for table, n in counts_before.items() if table in manifest["counts"]
    }


# --- pre-upgrade backups: kept to the newest few, never half-written ------------------------------------


def _behind_by_one(engine) -> str:
    migrate.ensure_schema(engine)
    previous = ScriptDirectory.from_config(migrate._alembic_config()).get_revision(current_revision()).down_revision
    with engine.begin() as connection:
        connection.execute(text("UPDATE alembic_version SET version_num = :rev"), {"rev": previous})
    return previous


def _old_zip(folder: Path, name: str, age_days: int) -> Path:
    path = folder / name
    path.write_bytes(b"old")
    stamp = time.time() - age_days * 86400
    os.utime(path, (stamp, stamp))
    return path


def test_only_the_newest_pre_upgrade_backups_are_kept(data_dir, monkeypatch):
    engine = create_sqlite_engine(f"sqlite:///{data_dir / 'studybook.db'}")
    previous = _behind_by_one(engine)
    backups = data_dir / "backups"
    backups.mkdir()
    old = [_old_zip(backups, f"pre-upgrade-old{i}.zip", age_days=10 - i) for i in range(3)]
    others = [_old_zip(backups, name, age_days=30) for name in ("auto-20260101-090000.zip", "pre-restore-x.zip", "mine.zip")]
    monkeypatch.setattr(command, "upgrade", lambda *_args: None)

    migrate.ensure_schema(engine)

    kept = sorted(path.name for path in backups.glob("pre-upgrade-*.zip"))
    assert kept == sorted([f"pre-upgrade-{previous}.zip", old[1].name, old[2].name])
    assert migrate.KEEP_PRE_UPGRADE_BACKUPS == 3
    assert all(path.exists() for path in others)


def test_a_failed_pre_upgrade_backup_leaves_no_zip_and_stops_the_upgrade(data_dir, monkeypatch):
    engine = create_sqlite_engine(f"sqlite:///{data_dir / 'studybook.db'}")
    previous = _behind_by_one(engine)

    def broken(db, out_path, **kwargs):
        out_path.write_bytes(b"half a zip")
        raise OSError("No space left on device")

    monkeypatch.setattr(backup_service, "write_backup", broken)
    monkeypatch.setattr(command, "upgrade", lambda *_args: pytest.fail("upgraded without a backup"))

    with pytest.raises(OSError, match="No space"):
        migrate.ensure_schema(engine)

    assert list((data_dir / "backups").iterdir()) == []
    assert version(engine) == previous

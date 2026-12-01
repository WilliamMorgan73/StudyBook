"""add years (#101): years table, modules.year_id, app_settings.current_year_id; drop max_credits

Revision ID: a1f4c7e9d3b5
Revises: e7a3c9d5b2f1
Create Date: 2026-12-01 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a1f4c7e9d3b5"
down_revision: str | None = "e7a3c9d5b2f1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "years",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("weighting", sa.Float(), nullable=True),
        sa.Column("credit_cap", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(), server_default=sa.text("(CURRENT_TIMESTAMP)"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    # Plain ALTER TABLE ... ADD COLUMN ... REFERENCES, not `op.add_column` (which would try a separate
    # ADD CONSTRAINT SQLite can't do) or a batch rebuild: rebuilding `modules` with foreign keys on would
    # cascade-delete everything that belongs to a module. SQLite allows a REFERENCES column here only
    # with a NULL default, which is why `year_id` is nullable.
    op.execute("ALTER TABLE modules ADD COLUMN year_id INTEGER REFERENCES years (id)")
    op.execute("ALTER TABLE app_settings ADD COLUMN current_year_id INTEGER REFERENCES years (id) ON DELETE SET NULL")

    # Every existing install gets one "Year 1" holding all its modules, with the old credit cap.
    conn = op.get_bind()
    has_settings = conn.execute(sa.text("SELECT count(*) FROM app_settings")).scalar()
    has_modules = conn.execute(sa.text("SELECT count(*) FROM modules")).scalar()
    if has_settings or has_modules:
        cap = conn.execute(sa.text("SELECT max_credits FROM app_settings ORDER BY id LIMIT 1")).scalar()
        conn.execute(
            sa.text("INSERT INTO years (id, name, position, credit_cap) VALUES (1, 'Year 1', 0, :cap)"),
            {"cap": cap},
        )
        conn.execute(sa.text("UPDATE modules SET year_id = 1"))
        conn.execute(sa.text("UPDATE app_settings SET current_year_id = 1"))

    # Native DROP COLUMN (SQLite 3.35+); nothing references it.
    op.drop_column("app_settings", "max_credits")


def downgrade() -> None:
    """Only for a database that reached this revision by upgrading: there `modules.year_id` is a column-level
    REFERENCES that SQLite can drop natively. On one built by `create_all` it's a table-level constraint, and
    dropping it would need a rebuild of `modules`, which (see upgrade) isn't safe, so this refuses there."""
    with op.batch_alter_table("app_settings") as batch:  # nothing references app_settings, so a rebuild is safe
        batch.add_column(sa.Column("max_credits", sa.Integer(), nullable=True))
    op.execute(
        "UPDATE app_settings SET max_credits = "
        "(SELECT credit_cap FROM years WHERE years.id = app_settings.current_year_id)"
    )
    with op.batch_alter_table("app_settings") as batch:
        batch.drop_column("current_year_id")
    op.drop_column("modules", "year_id")
    op.drop_table("years")

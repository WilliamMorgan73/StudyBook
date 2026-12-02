"""add dashboard scroll toggles (#106)

Revision ID: 4dc83d475574
Revises: b7d2e4f6a8c1
Create Date: 2026-12-02 15:57:48.645155

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "4dc83d475574"
down_revision: str | None = "b7d2e4f6a8c1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Native ADD COLUMN, not a batch rebuild: rebuilding `modules` with foreign keys on would cascade-delete
    # everything that belongs to a module. The server defaults fill existing settings with false (fixed boards).
    op.add_column("app_settings", sa.Column("dashboard_scroll", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column(
        "app_settings", sa.Column("default_module_scroll", sa.Boolean(), server_default=sa.false(), nullable=False)
    )
    op.add_column("modules", sa.Column("dashboard_scroll", sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column("modules", "dashboard_scroll")
    op.drop_column("app_settings", "default_module_scroll")
    op.drop_column("app_settings", "dashboard_scroll")

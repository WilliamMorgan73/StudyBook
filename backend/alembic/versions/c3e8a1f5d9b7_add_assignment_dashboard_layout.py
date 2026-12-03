"""add assignment page layouts (#63)

Revision ID: c3e8a1f5d9b7
Revises: 4dc83d475574
Create Date: 2026-12-03 10:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c3e8a1f5d9b7"
down_revision: str | None = "4dc83d475574"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Native ADD COLUMN, not a batch rebuild: rebuilding `assignments` with foreign keys on would
    # cascade-delete its to-dos, attachments and revision sessions. Null means the default layout.
    op.add_column("assignments", sa.Column("dashboard_layout", sa.JSON(), nullable=True))
    op.add_column("assignments", sa.Column("dashboard_scroll", sa.Boolean(), nullable=True))


def downgrade() -> None:
    op.drop_column("assignments", "dashboard_scroll")
    op.drop_column("assignments", "dashboard_layout")

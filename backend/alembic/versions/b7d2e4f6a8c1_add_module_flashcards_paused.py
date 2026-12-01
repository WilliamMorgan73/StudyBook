"""add flashcards_paused to modules (#146)

Revision ID: b7d2e4f6a8c1
Revises: a1f4c7e9d3b5
Create Date: 2026-12-01 18:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "b7d2e4f6a8c1"
down_revision: str | None = "a1f4c7e9d3b5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Native ADD COLUMN, not a batch rebuild: rebuilding `modules` with foreign keys on would cascade-delete
    # everything that belongs to a module. The server default fills existing rows with false.
    op.add_column("modules", sa.Column("flashcards_paused", sa.Boolean(), server_default=sa.false(), nullable=False))


def downgrade() -> None:
    op.drop_column("modules", "flashcards_paused")

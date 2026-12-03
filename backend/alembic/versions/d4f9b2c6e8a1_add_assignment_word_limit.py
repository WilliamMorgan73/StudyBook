"""add assignment word limits (#176)

Revision ID: d4f9b2c6e8a1
Revises: c3e8a1f5d9b7
Create Date: 2026-12-03 16:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d4f9b2c6e8a1"
down_revision: str | None = "c3e8a1f5d9b7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Native ADD COLUMN, not a batch rebuild: rebuilding `assignments` with foreign keys on would
    # cascade-delete its to-dos, attachments and revision sessions. Null means no limit.
    op.add_column("assignments", sa.Column("word_limit", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("assignments", "word_limit")

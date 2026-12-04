"""add app_settings.check_for_updates (#117)

Revision ID: f651ca093e06
Revises: d4f9b2c6e8a1
Create Date: 2026-12-04 10:55:16.023091

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f651ca093e06"
down_revision: str | None = "d4f9b2c6e8a1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Native ADD COLUMN, not a batch rebuild, like the other column additions. On for existing installs too.
    op.add_column(
        "app_settings",
        sa.Column("check_for_updates", sa.Boolean(), server_default=sa.text("1"), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("app_settings", "check_for_updates")

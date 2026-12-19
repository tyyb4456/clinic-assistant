"""users.removed_at: a member removed from the Clerk organization

The Clerk webhook marks the users row instead of deleting it, because documents
(uploaded_by) still point to it. The row is cleared again if the person is added back
or signs in with a valid token for the organization.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-19
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: str | Sequence[str] | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("removed_at", sa.TIMESTAMP(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "removed_at")

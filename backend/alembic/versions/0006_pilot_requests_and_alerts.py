"""Pilot requests from the landing page, and the clinic's alert email

- clinics.notification_email: who is emailed when a patient is handed off (medical advice
  or emergency). NULL = no alerts.
- pilot_requests: "Book a free pilot" form entries. Not a tenant table: they come from
  clinics that are not customers yet, so there is no clinic_id. The API's role can only
  INSERT, so the API can never read or leak them. Read them with
  scripts/list_pilot_requests.py, which connects as the owner role.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | Sequence[str] | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

APP_ROLE = "clinic_app"


def upgrade() -> None:
    op.add_column("clinics", sa.Column("notification_email", sa.Text(), nullable=True))
    op.create_table(
        "pilot_requests",
        sa.Column(
            "id", sa.UUID(), server_default=sa.text("gen_random_uuid()"), primary_key=True
        ),
        sa.Column("clinic_name", sa.Text(), nullable=False),
        sa.Column("contact_name", sa.Text(), nullable=False),
        sa.Column("contact", sa.Text(), nullable=False),
        sa.Column("doctors", sa.Text(), nullable=False),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("doctors IN ('1','2-5','6+')", name="ck_pilot_requests_doctors"),
    )
    op.execute(f"GRANT INSERT ON pilot_requests TO {APP_ROLE}")


def downgrade() -> None:
    op.drop_table("pilot_requests")
    op.drop_column("clinics", "notification_email")

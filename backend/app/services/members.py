"""Keeps the `users` mirror in step with Clerk organization memberships (webhook events).

The role in a staff member's token is what grants permissions; this mirror is for display
and for `documents.uploaded_by`. A removed member's row is marked `removed_at`, not
deleted, because their uploads still point to it.
"""

import logging
import uuid
from dataclasses import dataclass
from typing import Any, Literal

from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clerk import map_role
from app.db.models import User
from app.db.session import set_tenant

logger = logging.getLogger(__name__)

MEMBERSHIP_EVENTS = (
    "organizationMembership.created",
    "organizationMembership.updated",
    "organizationMembership.deleted",
)

Outcome = Literal["ignored", "unknown_organization", "updated", "removed"]


class InvalidEvent(Exception):
    """The event is missing the fields we need."""


@dataclass(frozen=True)
class Membership:
    org_id: str
    clerk_user_id: str
    role: str | None
    email: str | None


def parse_membership(data: Any) -> Membership:
    """Clerk's OrganizationMembership object: organization.id, public_user_data, role."""
    try:
        org_id = data["organization"]["id"]
        user = data["public_user_data"]
        clerk_user_id = user["user_id"]
    except (KeyError, TypeError) as exc:
        raise InvalidEvent("not an organization membership") from exc
    if not isinstance(org_id, str) or not isinstance(clerk_user_id, str):
        raise InvalidEvent("not an organization membership")
    identifier = user.get("identifier")
    email = identifier if isinstance(identifier, str) and "@" in identifier else None
    role = data.get("role")
    return Membership(org_id, clerk_user_id, role if isinstance(role, str) else None, email)


async def apply_event(session: AsyncSession, event_type: str, data: Any) -> Outcome:
    if event_type not in MEMBERSHIP_EVENTS:
        return "ignored"
    member = parse_membership(data)

    clinic_id: uuid.UUID | None = await session.scalar(
        select(func.clinic_id_for_clerk_org(member.org_id))
    )
    if clinic_id is None:
        # An organization not linked to a clinic (yet). Nothing to mirror.
        return "unknown_organization"
    await set_tenant(session, clinic_id)

    if event_type == "organizationMembership.deleted":
        await session.execute(
            update(User)
            .where(User.clinic_id == clinic_id, User.clerk_user_id == member.clerk_user_id)
            .values(removed_at=func.now())
        )
        await session.commit()
        logger.info("member_removed", extra={"clinic_id": str(clinic_id)})
        return "removed"

    role = map_role(member.role)
    values: dict[str, Any] = {"role": role}
    if member.email:
        values["email"] = member.email
    if event_type == "organizationMembership.created":
        values["removed_at"] = None  # added back after being removed
    await session.execute(
        insert(User)
        .values(clinic_id=clinic_id, clerk_user_id=member.clerk_user_id, **values)
        .on_conflict_do_update(constraint="uq_users_clinic_clerk_user", set_=values)
    )
    await session.commit()
    return "updated"

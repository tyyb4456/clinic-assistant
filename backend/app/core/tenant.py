"""Where a request's clinic comes from. Never from the request body.

- Staff:    Clerk token -> active organization -> clinic_id_for_clerk_org()
- Patients: URL slug /c/{slug} -> clinic_id_for_slug()

Both dependencies scope the request's database session to that clinic, so row-level
security hides every other clinic's rows for the rest of the request.
"""

import hashlib
import uuid
from dataclasses import dataclass
from typing import Annotated, Literal

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clerk import (
    ClerkAuthError,
    ClerkVerifier,
    NoActiveOrganization,
    Role,
    get_clerk_verifier,
)
from app.db.models import Base, Conversation, User
from app.db.session import DbSession, set_tenant


@dataclass(frozen=True)
class TenantContext:
    clinic_id: uuid.UUID
    kind: Literal["staff", "patient"]
    role: Role | None = None  # staff only
    user_id: uuid.UUID | None = None  # staff only: our users.id


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status.HTTP_401_UNAUTHORIZED, detail=detail, headers={"WWW-Authenticate": "Bearer"}
    )


async def get_staff_context(
    session: DbSession,
    verifier: Annotated[ClerkVerifier, Depends(get_clerk_verifier)],
    authorization: Annotated[str | None, Header()] = None,
) -> TenantContext:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise _unauthorized("Sign in required")

    try:
        identity = await verifier.verify(token)
    except ClerkAuthError as exc:
        raise _unauthorized("Invalid or expired session") from exc
    except NoActiveOrganization as exc:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Choose a clinic first") from exc

    clinic_id = await session.scalar(select(func.clinic_id_for_clerk_org(identity.org_id)))
    if clinic_id is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "This organization is not linked to a clinic"
        )
    await set_tenant(session, clinic_id)

    # Keep the users mirror up to date (first sign-in creates the row). A valid token for
    # the organization means the person is a member now, even if a webhook said otherwise.
    user_id = await session.scalar(
        insert(User)
        .values(clinic_id=clinic_id, clerk_user_id=identity.user_id, role=identity.role)
        .on_conflict_do_update(
            constraint="uq_users_clinic_clerk_user",
            set_={"role": identity.role, "last_seen_at": func.now(), "removed_at": None},
        )
        .returning(User.id)
    )
    await session.commit()

    return TenantContext(clinic_id=clinic_id, kind="staff", role=identity.role, user_id=user_id)


async def get_patient_context(slug: str, session: DbSession) -> TenantContext:
    clinic_id = await session.scalar(select(func.clinic_id_for_slug(slug)))
    if clinic_id is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Clinic not found")
    await set_tenant(session, clinic_id)
    return TenantContext(clinic_id=clinic_id, kind="patient")


StaffContext = Annotated[TenantContext, Depends(get_staff_context)]
PatientContext = Annotated[TenantContext, Depends(get_patient_context)]


def require_owner(ctx: StaffContext) -> TenantContext:
    if ctx.role != "owner":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the clinic owner can do this")
    return ctx


OwnerContext = Annotated[TenantContext, Depends(require_owner)]


# ── Patient sessions ──
def hash_session_token(token: str) -> str:
    """Only this hash is stored. A leaked database does not reveal usable tokens."""
    return hashlib.sha256(token.encode()).hexdigest()


async def get_patient_conversation(
    ctx: PatientContext,
    session: DbSession,
    x_session_token: Annotated[str | None, Header()] = None,
) -> Conversation:
    if not x_session_token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session token required")
    conversation = await session.scalar(
        select(Conversation).where(
            Conversation.clinic_id == ctx.clinic_id,
            Conversation.session_id == hash_session_token(x_session_token),
        )
    )
    if conversation is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Session not found")
    return conversation


PatientConversation = Annotated[Conversation, Depends(get_patient_conversation)]


# ── Lookups ──
async def get_or_404[M: Base](
    session: AsyncSession, ctx: TenantContext, model: type[M], record_id: uuid.UUID
) -> M:
    """Another clinic's record is 'not found', never 'forbidden', so its existence stays hidden."""
    record = await session.get(model, record_id)
    if record is None or getattr(record, "clinic_id", None) != ctx.clinic_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
    return record

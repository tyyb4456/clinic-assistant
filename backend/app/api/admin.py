"""Staff endpoints. The clinic comes from the Clerk token's active organization."""

import uuid

from fastapi import APIRouter
from pydantic import BaseModel

from app.core.clerk import Role
from app.core.tenant import StaffContext
from app.db.models import Clinic
from app.db.session import DbSession

router = APIRouter(prefix="/admin", tags=["admin"])


class ClinicSummary(BaseModel):
    id: uuid.UUID
    name: str
    slug: str


class Me(BaseModel):
    user_id: uuid.UUID
    role: Role
    clinic: ClinicSummary


@router.get("/me")
async def me(ctx: StaffContext, session: DbSession) -> Me:
    clinic = await session.get_one(Clinic, ctx.clinic_id)
    return Me(
        user_id=ctx.user_id,
        role=ctx.role,
        clinic=ClinicSummary(id=clinic.id, name=clinic.name, slug=clinic.slug),
    )

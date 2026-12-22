"""Clinic settings: every staff member can read them, only the owner can change them."""

from fastapi import APIRouter

from app.core.tenant import OwnerContext, StaffContext
from app.db.models import Clinic
from app.db.session import DbSession
from app.schemas.clinic import ClinicSettings, ClinicSettingsUpdate

router = APIRouter(prefix="/admin/clinic", tags=["clinic"])


@router.get("")
async def get_clinic(ctx: StaffContext, session: DbSession) -> ClinicSettings:
    return ClinicSettings.model_validate(await session.get_one(Clinic, ctx.clinic_id))


@router.patch("")
async def update_clinic(
    body: ClinicSettingsUpdate, ctx: OwnerContext, session: DbSession
) -> ClinicSettings:
    """Owner only. The next chat reply uses the new values. An empty string clears the
    handoff contact, emergency message or alert email."""
    clinic = await session.get_one(Clinic, ctx.clinic_id)
    for field, value in body.model_dump(exclude_unset=True).items():
        if field == "default_language" and value is None:
            continue  # required column: "not sent" and null both mean "keep it"
        setattr(clinic, field, value or None)
    await session.commit()
    return ClinicSettings.model_validate(clinic)

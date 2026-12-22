"""The landing page's pilot form. Public: no login and no clinic."""

from fastapi import APIRouter, status

from app.db.session import DbSession
from app.schemas.pilot import PilotRequestIn
from app.services import pilot as service

router = APIRouter(prefix="/pilot-requests", tags=["pilot"])


@router.post("", status_code=status.HTTP_204_NO_CONTENT)
async def create_pilot_request(body: PilotRequestIn, session: DbSession) -> None:
    """Success means the request is saved, whether or not the email goes out."""
    await service.save_request(session, body)

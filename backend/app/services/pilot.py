"""Saves pilot requests and emails them to the team (PILOT_NOTIFY_EMAIL)."""

import logging
import time
import uuid
from collections import deque

from sqlalchemy import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.models import PilotRequest
from app.schemas.pilot import PilotRequestIn
from app.services import mailer

log = logging.getLogger(__name__)

# The form is public: cap the emails (per process), never the saved requests
EMAILS_PER_HOUR = 20
_sent: deque[float] = deque()


async def save_request(session: AsyncSession, data: PilotRequestIn) -> None:
    # A plain INSERT with our own id: the API's role may not read this table, so no RETURNING
    await session.execute(
        insert(PilotRequest)
        .values(
            id=uuid.uuid4(),
            clinic_name=data.clinic_name,
            contact_name=data.name,
            contact=data.contact,
            doctors=data.doctors,
            message=data.message,
        )
        .inline()
    )
    await session.commit()
    _notify(data)


def _notify(data: PilotRequestIn) -> None:
    to = get_settings().pilot_notify_email
    if not to:
        log.warning("Pilot request saved, nobody emailed: PILOT_NOTIFY_EMAIL is not set")
        return
    now = time.monotonic()
    while _sent and now - _sent[0] > 3600:
        _sent.popleft()
    if len(_sent) >= EMAILS_PER_HOUR:
        log.warning("Pilot request saved, email skipped: hourly limit reached")
        return
    _sent.append(now)
    body = (
        f"Clinic:   {data.clinic_name}\n"
        f"Name:     {data.name}\n"
        f"Contact:  {data.contact}\n"
        f"Doctors:  {data.doctors}\n\n"
        f"{data.message or '(no message)'}\n"
    )
    mailer.send_in_background(to, f"Pilot request: {data.clinic_name}", body, kind="pilot request")

"""Emails the clinic when a patient is handed off (medical advice or emergency).

The chat is anonymous, so staff cannot reply to the patient; the email tells them what was
asked and that the patient was told to call. Anyone can open the chat, so alerts are capped
from the saved messages: a repeat in the same conversation within REPEAT_WINDOW sends
nothing, and a clinic gets at most HOURLY_LIMIT an hour. Both count each intent on its own,
so a run of medicine questions never silences an emergency.
"""

import logging
import uuid
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.models import Message
from app.services import mailer

log = logging.getLogger(__name__)

REPEAT_WINDOW = timedelta(minutes=10)
HOURLY_LIMIT = 30


async def is_due(session: AsyncSession, message: Message) -> bool:
    """Whether this saved handoff reply should be emailed. Same transaction as the save."""
    if message.answer_status != "handed_off":
        return False
    earlier = (
        Message.clinic_id == message.clinic_id,
        Message.answer_status == "handed_off",
        Message.intent == message.intent,
        Message.id != message.id,
    )
    repeats = await session.scalar(
        select(func.count()).where(
            *earlier,
            Message.conversation_id == message.conversation_id,
            Message.created_at > func.now() - REPEAT_WINDOW,
        )
    )
    if repeats:
        return False
    last_hour = await session.scalar(
        select(func.count()).where(*earlier, Message.created_at > func.now() - timedelta(hours=1))
    )
    if last_hour >= HOURLY_LIMIT:
        log.warning("Handoff alert skipped: hourly limit reached for clinic %s", message.clinic_id)
        return False
    return True


def send_handoff_alert(
    to: str,
    *,
    clinic_id: uuid.UUID,
    clinic_name: str,
    intent: str | None,
    masked_question: str,
    handoff_contact: str | None,
) -> None:
    emergency = intent == "emergency"
    subject = (
        f"EMERGENCY question in {clinic_name} chat"
        if emergency
        else f"Medical question in {clinic_name} chat"
    )
    told = (
        "They were told to go to the nearest emergency department or call an ambulance."
        if emergency
        else "They were told a doctor needs to answer that."
    )
    contact = (
        f"They were given this number: {handoff_contact}"
        if handoff_contact
        else "They were NOT given a number to call: add one in Clinic settings."
    )
    body = (
        f"A patient asked:\n\n    {' '.join(masked_question.split())}\n\n"
        f"{told}\n{contact}\n\n"
        "The chat is anonymous, so you can't reply to this patient from here.\n"
        f"All open questions: {get_settings().app_url_resolved}/admin/unanswered\n"
    )
    mailer.send_in_background(to, subject, body, kind=f"handoff clinic={clinic_id}")

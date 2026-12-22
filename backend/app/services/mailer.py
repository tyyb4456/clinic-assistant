"""Outgoing email over SMTP (any provider). Off until SMTP_HOST and SMTP_FROM are set.

Email is always a side effect of something already saved, so it is sent in the background
and a failure is logged, never raised to the patient or visitor.
"""

import asyncio
import logging
import smtplib
import ssl
from email.message import EmailMessage

from app.core.config import get_settings

log = logging.getLogger(__name__)

TIMEOUT_SECONDS = 20
# asyncio keeps only weak references to tasks; hold them here until they finish
_tasks: set[asyncio.Task] = set()


def is_configured() -> bool:
    settings = get_settings()
    return bool(settings.smtp_host and settings.smtp_from)


def send_email(to: str, subject: str, body: str) -> None:
    """Blocking. Raises OSError or smtplib.SMTPException on failure."""
    settings = get_settings()
    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = to
    message["Subject"] = " ".join(subject.split())  # a header can't contain line breaks
    message.set_content(body)

    context = ssl.create_default_context()
    if settings.smtp_port == 465:
        smtp = smtplib.SMTP_SSL(
            settings.smtp_host, settings.smtp_port, timeout=TIMEOUT_SECONDS, context=context
        )
    else:
        smtp = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=TIMEOUT_SECONDS)
    with smtp:
        if settings.smtp_port != 465 and settings.smtp_starttls:
            smtp.starttls(context=context)
        if settings.smtp_username:
            smtp.login(settings.smtp_username, settings.smtp_password)
        smtp.send_message(message)


def send_in_background(to: str, subject: str, body: str, *, kind: str) -> None:
    """Queue an email and return at once. `kind` names it in the logs (never the content)."""
    if not is_configured():
        log.warning("Email not sent (%s): SMTP is not configured", kind)
        return

    async def _send() -> None:
        try:
            await asyncio.to_thread(send_email, to, subject, body)
            log.info("Email sent (%s)", kind)
        except Exception:
            log.exception("Email failed (%s)", kind)

    task = asyncio.create_task(_send())
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)


async def drain() -> None:
    """Wait for queued emails (at shutdown, and in tests)."""
    if _tasks:
        await asyncio.wait(set(_tasks), timeout=TIMEOUT_SECONDS)

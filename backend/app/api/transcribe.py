"""Patient voice notes: POST /c/{slug}/transcribe, audio in, text out.

The request body is the recording itself, not a form: a form upload over 1 MB is written to
a temporary file, and a patient's voice must never touch the disk. HTTP only; the work is in
services/transcribe.py.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status

from app.core.tenant import PatientContext, PatientConversation
from app.db.session import DbSession
from app.schemas.chat import TranscriptOut
from app.services import transcribe as service

router = APIRouter(prefix="/c/{slug}", tags=["patient"])


def require_transcriber() -> service.Transcriber:
    try:
        return service.get_transcriber()
    except service.TranscriptionNotConfigured as exc:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, "Voice notes are not available"
        ) from exc


async def _read_limited(request: Request) -> bytes:
    """The body, in memory. Stops reading as soon as it is too large."""
    audio = bytearray()
    async for chunk in request.stream():
        audio += chunk
        if len(audio) > service.MAX_AUDIO_BYTES:
            raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "The recording is too large")
    return bytes(audio)


@router.post("/transcribe")
async def transcribe(
    request: Request,
    ctx: PatientContext,
    conversation: PatientConversation,
    transcriber: Annotated[service.Transcriber, Depends(require_transcriber)],
    limiter: Annotated[service.VoiceLimiter, Depends(service.get_voice_limiter)],
    session: DbSession,
    content_type: Annotated[str, Header()] = "",
) -> TranscriptOut:
    """What the patient said, for them to check and send. "" when nobody spoke."""
    clinic_id, conversation_id = ctx.clinic_id, conversation.id
    # The session is checked. Free the connection: reading and transcribing can take a while
    await session.close()

    audio = await _read_limited(request)
    try:
        mime_type = service.audio_type(content_type, audio)
    except service.UnsupportedAudio as exc:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, str(exc)) from exc
    if not limiter.allow(clinic_id, conversation_id):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS, "Too many voice notes. Try again later."
        )
    try:
        return TranscriptOut(text=await transcriber.transcribe(audio, mime_type))
    except service.TranscriptionError as exc:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY, "The recording could not be turned into text"
        ) from exc

"""Voice notes to text, with Google Gemini. Speech to text only: the patient reads the text,
can change it, and sends it through the normal chat, where the safety checks run.

The audio is held in memory for one request. It is never written to disk and never logged,
and neither is the text: logs carry only the status, size and time taken.
"""

import asyncio
import logging
import re
import time
import uuid
from collections import deque
from collections.abc import Callable
from functools import lru_cache
from typing import Protocol

from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from app.core.config import get_settings
from app.prompts import get_prompts

log = logging.getLogger(__name__)

# 60 s of speech is about 0.25 MB as Opus and 1 MB as Safari's AAC
MAX_AUDIO_BYTES = 2 * 1024 * 1024
TIMEOUT_SECONDS = 25.0  # per attempt; the browser gives up after 60
ATTEMPTS = 2
RETRYABLE_CODES = {429, 500, 502, 503, 504}

# Devanagari and the other Indic scripts. Spoken Urdu sounds like Hindi, and a model may write
# it that way: most patients could not read it, and no emergency keyword would match it.
_INDIC_SCRIPT = re.compile(r"[\u0900-\u0DFF]")


class UnsupportedAudio(ValueError):
    pass


class TranscriptionError(RuntimeError):
    """No transcript could be produced. The message holds no audio and no text."""


class TranscriptionNotConfigured(RuntimeError):
    pass


class Transcriber(Protocol):
    async def transcribe(self, audio: bytes, mime_type: str) -> str: ...


def audio_type(content_type: str, audio: bytes) -> str:
    """The MIME type to send to Gemini. The declared type and the first bytes must agree."""
    declared = content_type.partition(";")[0].strip().lower()
    if declared == "audio/webm" and audio.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm"
    if declared == "audio/mp4" and audio[4:8] == b"ftyp":
        return "audio/m4a"  # Google lists M4A (the same container), not audio/mp4
    raise UnsupportedAudio("Only WebM and MP4 audio is supported")


class _Transcript(BaseModel):
    speech: bool
    text: str


# A patient describing an emergency must be written down, not filtered out
_NO_FILTERS = [
    types.SafetySetting(category=category, threshold=types.HarmBlockThreshold.OFF)
    for category in (
        types.HarmCategory.HARM_CATEGORY_HARASSMENT,
        types.HarmCategory.HARM_CATEGORY_HATE_SPEECH,
        types.HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
        types.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
    )
]


class GeminiTranscriber:
    def __init__(self, client: genai.Client, model: str, *, retry_delay: float = 1.0) -> None:
        self._client = client
        self._model = model
        self._retry_delay = retry_delay

    async def transcribe(self, audio: bytes, mime_type: str) -> str:
        """What was said, or "" if nobody spoke. Raises TranscriptionError."""
        started = time.monotonic()
        status = "failed"
        try:
            for attempt in range(1, ATTEMPTS + 1):
                try:
                    async with asyncio.timeout(TIMEOUT_SECONDS):
                        text = await self._call(audio, mime_type)
                    status = "ok" if text else "no_speech"
                    return text
                except TranscriptionError as exc:
                    status = str(exc)
                    retryable = True
                except errors.APIError as exc:
                    # Only the status code: the error's own text can repeat the request
                    status = f"error {exc.code}"
                    retryable = exc.code in RETRYABLE_CODES
                except Exception as exc:
                    # Network trouble. Everything, because the SDK picks its own HTTP library
                    # (httpx, httpx2 or aiohttp), each with its own exceptions
                    status = f"error {type(exc).__name__}"
                    retryable = True
                if not retryable or attempt == ATTEMPTS:
                    break
                await asyncio.sleep(self._retry_delay)
            raise TranscriptionError(status)
        finally:
            log.info(
                "transcribe model=%s status=%s bytes=%d ms=%d",
                self._model,
                status,
                len(audio),
                (time.monotonic() - started) * 1000,
            )

    async def _call(self, audio: bytes, mime_type: str) -> str:
        response = await self._client.aio.models.generate_content(
            model=self._model,
            contents=[types.Part.from_bytes(data=audio, mime_type=mime_type)],
            config=types.GenerateContentConfig(
                system_instruction=get_prompts().transcribe,
                response_mime_type="application/json",
                response_schema=_Transcript,
                thinking_config=types.ThinkingConfig(thinking_level=types.ThinkingLevel.LOW),
                max_output_tokens=4096,
                safety_settings=_NO_FILTERS,
            ),
        )
        try:
            result = _Transcript.model_validate_json(response.text or "")
        except ValidationError:
            # Blocked, cut off or not JSON. `from None`: the error would quote the text
            raise TranscriptionError("unreadable reply") from None
        text = result.text.strip() if result.speech else ""
        if _INDIC_SCRIPT.search(text):
            raise TranscriptionError("wrong script")
        return text


@lru_cache
def get_transcriber() -> Transcriber:
    settings = get_settings()
    if not settings.google_api_key or not settings.transcribe_model:
        raise TranscriptionNotConfigured("GOOGLE_API_KEY or TRANSCRIBE_MODEL is not set")
    # At DEBUG the SDK logs whole requests and replies, whatever LOG_LEVEL says
    logging.getLogger("google_genai").setLevel(logging.WARNING)
    return GeminiTranscriber(
        genai.Client(api_key=settings.google_api_key), settings.transcribe_model
    )


# ── Limits ──
MINUTE, HOUR = 60.0, 3600.0


class VoiceLimiter:
    """Caps Gemini calls per session, and per clinic because anyone can open new sessions.

    Counted in memory, so per server process and reset by a restart.
    """

    SESSION_PER_MINUTE = 5
    SESSION_PER_HOUR = 30
    CLINIC_PER_HOUR = 120

    def __init__(self, clock: Callable[[], float] = time.monotonic) -> None:
        self._clock = clock
        self._sessions: dict[uuid.UUID, deque[float]] = {}
        self._clinics: dict[uuid.UUID, deque[float]] = {}

    def allow(self, clinic_id: uuid.UUID, conversation_id: uuid.UUID) -> bool:
        """Count one voice note, or return False if a limit is reached."""
        now = self._clock()
        for table in (self._sessions, self._clinics):
            for key, times in list(table.items()):
                while times and now - times[0] >= HOUR:
                    times.popleft()
                if not times:
                    del table[key]

        session = self._sessions.get(conversation_id, ())
        clinic = self._clinics.get(clinic_id, ())
        if (
            sum(now - t < MINUTE for t in session) >= self.SESSION_PER_MINUTE
            or len(session) >= self.SESSION_PER_HOUR
            or len(clinic) >= self.CLINIC_PER_HOUR
        ):
            return False
        self._sessions.setdefault(conversation_id, deque()).append(now)
        self._clinics.setdefault(clinic_id, deque()).append(now)
        return True


@lru_cache
def get_voice_limiter() -> VoiceLimiter:
    return VoiceLimiter()

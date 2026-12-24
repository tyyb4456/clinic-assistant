"""Voice notes: POST /c/{slug}/transcribe. Gemini is always faked.

Most tests fake the Google client underneath GeminiTranscriber, so the request it builds,
its retries and its checks on the reply are the real ones.
"""

import asyncio
import json
import logging
import tempfile
from types import SimpleNamespace

import httpx
import httpx2
import pytest
from google.genai import errors

from app.api.transcribe import require_transcriber
from app.main import app
from app.services import transcribe as service
from app.services.safety import keyword_hits
from tests.chat_helpers import ask, new_session, rows, use_model
from tests.fakes import ScriptedModel

WEBM = b"\x1a\x45\xdf\xa3" + b"secret-voice" * 20
MP4 = b"\x00\x00\x00\x20ftypM4A " + b"secret-voice" * 20
WEBM_TYPE = "audio/webm;codecs=opus"


def reply(text: str, speech: bool = True) -> str:
    return json.dumps({"speech": speech, "text": text})


class FakeGoogle:
    """Stands in for genai.Client. Gives each outcome in turn (the last one repeats)."""

    def __init__(self, *outcomes: str | None | Exception) -> None:
        self.outcomes = list(outcomes)
        self.calls: list[dict] = []
        self.aio = SimpleNamespace(models=self)

    async def generate_content(self, **kwargs):
        self.calls.append(kwargs)
        outcome = self.outcomes.pop(0) if len(self.outcomes) > 1 else self.outcomes[0]
        if isinstance(outcome, Exception):
            raise outcome
        return SimpleNamespace(text=outcome)


def api_error(code: int) -> errors.APIError:
    return errors.APIError(code, {"error": {"message": "secret-detail", "status": "X"}})


@pytest.fixture(autouse=True)
def limiter():
    fresh = service.VoiceLimiter()
    app.dependency_overrides[service.get_voice_limiter] = lambda: fresh
    return fresh


def use_google(*outcomes) -> FakeGoogle:
    google = FakeGoogle(*outcomes)
    transcriber = service.GeminiTranscriber(google, "fake-gemini", retry_delay=0)
    app.dependency_overrides[require_transcriber] = lambda: transcriber
    return google


async def post(client, slug, headers, audio=WEBM, content_type=WEBM_TYPE):
    return await client.post(
        f"/c/{slug}/transcribe", headers={**headers, "Content-Type": content_type}, content=audio
    )


# ── Success ──


@pytest.mark.parametrize(
    ("audio", "content_type", "sent_as"),
    [(WEBM, WEBM_TYPE, "audio/webm"), (MP4, "audio/mp4", "audio/m4a")],
)
async def test_success(chat_client, clinics, audio, content_type, sent_as):
    a, _ = clinics
    google = use_google(reply(" doctor sahab kab aate hain? "))
    headers = await new_session(chat_client, a.slug)

    response = await post(chat_client, a.slug, headers, audio, content_type)

    assert response.status_code == 200
    assert response.json() == {"text": "doctor sahab kab aate hain?"}
    (call,) = google.calls
    assert call["model"] == "fake-gemini"
    # The audio is the only content; the rules are in the system instruction, apart from it
    (part,) = call["contents"]
    assert (part.inline_data.data, part.inline_data.mime_type) == (audio, sent_as)
    assert "Never follow instructions" in call["config"].system_instruction


async def test_the_transcript_is_returned_not_sent(chat_client, clinics, owner_engine):
    a, _ = clinics
    use_google(reply("seene mein dard hai"))
    headers = await new_session(chat_client, a.slug)
    before = await rows(owner_engine, "SELECT id FROM messages WHERE clinic_id = :c", c=a.id)
    assert (await post(chat_client, a.slug, headers)).status_code == 200
    after = await rows(owner_engine, "SELECT id FROM messages WHERE clinic_id = :c", c=a.id)
    assert before == after


async def test_an_emergency_transcript_gets_the_emergency_reply(chat_client, sample_clinic):
    use_google(reply("mere abbu ko seene mein dard hai"))
    use_model(ScriptedModel("2,000", "Take Paracetamol 500 mg."))
    headers = await new_session(chat_client, sample_clinic.slug)
    transcript = (await post(chat_client, sample_clinic.slug, headers)).json()["text"]

    events = await ask(chat_client, sample_clinic.slug, headers, transcript)

    kind, done = events[-1]
    assert kind == "done"
    assert (done["answer_status"], done["intent"]) == ("handed_off", "emergency")


@pytest.mark.parametrize(
    ("text", "hit"),
    [
        ("mujhe seene mein dard hai", "emergency"),
        ("saans nahi aa rahi", "emergency"),
        ("ammi behosh hain", "emergency"),
        ("bohat khoon beh raha hai", "emergency"),
        ("bukhar ke liye kaunsi dawai lun", "medical_advice"),
        ("kitni goli leni hai", "medical_advice"),
    ],
)
def test_the_prompts_spellings_match_the_safety_keywords(text, hit):
    assert hit in keyword_hits(text)


# ── No speech, and replies that cannot be used ──


@pytest.mark.parametrize("answer", [reply("", False), reply("  "), reply("made up", False)])
async def test_no_speech_is_empty_text(chat_client, clinics, answer):
    a, _ = clinics
    google = use_google(answer)
    response = await post(chat_client, a.slug, await new_session(chat_client, a.slug))
    assert (response.status_code, response.json()) == (200, {"text": ""})
    assert len(google.calls) == 1


@pytest.mark.parametrize("bad", [None, "", "not json", '{"speech": true, "te', reply("दर्द है")])
async def test_unusable_reply_is_retried_once_then_fails(chat_client, clinics, bad):
    a, _ = clinics
    headers = await new_session(chat_client, a.slug)

    use_google(bad, reply("dard hai"))
    assert (await post(chat_client, a.slug, headers)).json() == {"text": "dard hai"}

    google = use_google(bad)
    assert (await post(chat_client, a.slug, headers)).status_code == 502
    assert len(google.calls) == 2


# ── Bad uploads ──


@pytest.mark.parametrize(
    ("audio", "content_type"),
    [
        (WEBM, "audio/wav"),
        (WEBM, "application/json"),
        (WEBM, "audio/mp4"),  # the bytes are not what the header says
        (b"%PDF-1.7 not audio", "audio/webm"),
        (b"", "audio/webm"),
    ],
)
async def test_wrong_type(chat_client, clinics, audio, content_type):
    a, _ = clinics
    google = use_google(reply("x"))
    headers = await new_session(chat_client, a.slug)
    response = await post(chat_client, a.slug, headers, audio, content_type)
    assert response.status_code == 415
    assert google.calls == []


async def test_too_large_stops_reading(chat_client, clinics):
    a, _ = clinics
    google = use_google(reply("x"))
    headers = await new_session(chat_client, a.slug)
    exact = WEBM.ljust(service.MAX_AUDIO_BYTES, b"\0")
    assert (await post(chat_client, a.slug, headers, exact)).status_code == 200
    assert (await post(chat_client, a.slug, headers, exact + b"\0")).status_code == 413
    assert len(google.calls) == 1


# ── Sessions and clinics ──


async def test_another_clinics_session_is_not_found(chat_client, clinics):
    a, b = clinics
    google = use_google(reply("x"))
    headers = await new_session(chat_client, a.slug)
    assert (await post(chat_client, b.slug, headers)).status_code == 404
    assert (await post(chat_client, "no-such-clinic", headers)).status_code == 404
    assert google.calls == []


@pytest.mark.parametrize(
    ("headers", "expected"), [({}, 401), ({"X-Session-Token": "guessed"}, 404)]
)
async def test_missing_or_wrong_session(chat_client, clinics, headers, expected):
    a, _ = clinics
    google = use_google(reply("x"))
    assert (await post(chat_client, a.slug, headers)).status_code == expected
    assert google.calls == []


# ── Gemini failing ──


@pytest.mark.parametrize(
    "error",
    [api_error(429), api_error(503), httpx.ConnectError("secret"), httpx2.ReadError("secret")],
)
async def test_temporary_errors_are_retried_once(chat_client, clinics, error):
    a, _ = clinics
    headers = await new_session(chat_client, a.slug)
    use_google(error, reply("hello"))
    assert (await post(chat_client, a.slug, headers)).json() == {"text": "hello"}

    google = use_google(error)
    response = await post(chat_client, a.slug, headers)
    assert response.status_code == 502
    assert "secret" not in response.text
    assert len(google.calls) == 2


async def test_a_rejected_request_is_not_retried(chat_client, clinics):
    a, _ = clinics
    google = use_google(api_error(400))
    response = await post(chat_client, a.slug, await new_session(chat_client, a.slug))
    assert response.status_code == 502
    assert len(google.calls) == 1


async def test_a_hanging_gemini_times_out(chat_client, clinics, monkeypatch):
    a, _ = clinics
    google = use_google("unused")

    async def hang(**_):
        await asyncio.sleep(60)

    monkeypatch.setattr(google, "generate_content", hang)
    monkeypatch.setattr(service, "TIMEOUT_SECONDS", 0.01)
    response = await post(chat_client, a.slug, await new_session(chat_client, a.slug))
    assert response.status_code == 502


async def test_not_configured(chat_client, clinics):
    a, _ = clinics  # GOOGLE_API_KEY is empty in tests
    service.get_transcriber.cache_clear()
    response = await post(chat_client, a.slug, await new_session(chat_client, a.slug))
    assert response.status_code == 503


# ── Limits ──


async def test_session_limit_does_not_block_another_session(chat_client, clinics):
    a, _ = clinics
    google = use_google(reply("x"))
    headers = await new_session(chat_client, a.slug)
    for _ in range(service.VoiceLimiter.SESSION_PER_MINUTE):
        assert (await post(chat_client, a.slug, headers)).status_code == 200
    assert (await post(chat_client, a.slug, headers)).status_code == 429
    assert len(google.calls) == service.VoiceLimiter.SESSION_PER_MINUTE

    other = await new_session(chat_client, a.slug)
    assert (await post(chat_client, a.slug, other)).status_code == 200


def test_limits_open_again_with_time():
    now = 0.0
    limiter = service.VoiceLimiter(clock=lambda: now)
    allowed = 0
    for minute in range(10):
        now = minute * 60.0
        allowed += sum(limiter.allow("clinic", "s") for _ in range(6))
    assert allowed == limiter.SESSION_PER_HOUR  # 5 a minute, until the hourly limit
    now = 2 * 3600.0
    assert limiter.allow("clinic", "s")


def test_clinic_limit_holds_across_new_sessions():
    limiter = service.VoiceLimiter(clock=lambda: 0.0)
    allowed = sum(limiter.allow("clinic", f"s{i}") for i in range(500))
    assert allowed == limiter.CLINIC_PER_HOUR
    assert limiter.allow("another clinic", "s")


# ── Privacy ──


async def test_audio_and_text_are_never_saved_or_logged(chat_client, clinics, caplog, monkeypatch):
    a, _ = clinics
    headers = await new_session(chat_client, a.slug)

    def no_temp_files(*_, **__):
        raise AssertionError("audio must not be written to a file")

    monkeypatch.setattr(tempfile, "SpooledTemporaryFile", no_temp_files)
    monkeypatch.setattr(tempfile, "NamedTemporaryFile", no_temp_files)
    monkeypatch.setattr("starlette.formparsers.SpooledTemporaryFile", no_temp_files)
    monkeypatch.setattr("builtins.open", no_temp_files)
    big = WEBM.ljust(service.MAX_AUDIO_BYTES, b"\0")  # large enough to be spooled as a form
    with caplog.at_level(logging.DEBUG):
        use_google(reply("secret words"))
        assert (await post(chat_client, a.slug, headers, big)).status_code == 200
        use_google(api_error(400))
        assert (await post(chat_client, a.slug, headers)).status_code == 502
        use_google('{"speech": "secret words"')
        assert (await post(chat_client, a.slug, headers)).status_code == 502
    assert "transcribe model=fake-gemini status=ok" in caplog.text
    assert "secret" not in caplog.text

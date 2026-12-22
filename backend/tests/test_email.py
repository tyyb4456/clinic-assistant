"""Staff alerts on a handoff, and pilot requests from the landing page. No real email."""

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.config import get_settings
from app.services import alerts, mailer, pilot
from tests.chat_helpers import ask, new_session, rows, use_model
from tests.clerk_tokens import auth_headers
from tests.fakes import ScriptedModel

EMERGENCY = "I have severe chest pain"
MEDICINE = "Which medicine should I take for fever? Call me on 0300-1234567"
PILOT = {
    "clinicName": "City Clinic",
    "name": "Dr. Sana",
    "contact": "+92 300 1234567",
    "doctors": "2-5",
    "message": "Hello",
}


@pytest.fixture
def outbox(monkeypatch):
    """Email turned on, with sent emails collected instead of sent."""
    sent: list[tuple[str, str, str]] = []
    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_host", "smtp.test")
    monkeypatch.setattr(settings, "smtp_from", "bot@test.example")
    monkeypatch.setattr(mailer, "send_email", lambda *args: sent.append(args))
    pilot._sent.clear()
    return sent


@pytest.fixture
async def alert_clinic(clinics, owner_engine):
    a, _ = clinics
    async with owner_engine.begin() as conn:
        await conn.execute(
            text("UPDATE clinics SET notification_email = 'desk@a.example' WHERE id = :id"),
            {"id": a.id},
        )
    use_model(ScriptedModel("no passage contains this", "unused"))
    return a


# ── Staff alerts ──
async def test_handoff_emails_the_clinic_with_identifiers_masked(chat_client, alert_clinic, outbox):
    headers = await new_session(chat_client, alert_clinic.slug)
    events = await ask(chat_client, alert_clinic.slug, headers, MEDICINE)
    await mailer.drain()

    assert events[-1][1]["answer_status"] == "handed_off"
    [(to, subject, body)] = outbox
    assert to == "desk@a.example"
    assert subject.startswith("Medical question")
    assert "Which medicine should I take" in body
    assert "0300-1234567" not in body and "[phone]" in body
    assert "/admin/unanswered" in body


async def test_repeat_is_not_emailed_but_an_emergency_still_is(chat_client, alert_clinic, outbox):
    headers = await new_session(chat_client, alert_clinic.slug)
    for message in (MEDICINE, MEDICINE, EMERGENCY, EMERGENCY):
        await ask(chat_client, alert_clinic.slug, headers, message)
    await mailer.drain()

    subjects = [subject for _, subject, _ in outbox]
    assert len(subjects) == 2
    assert sum(s.startswith("EMERGENCY") for s in subjects) == 1


async def test_hourly_limit_is_per_intent(chat_client, alert_clinic, outbox, monkeypatch):
    monkeypatch.setattr(alerts, "HOURLY_LIMIT", 1)
    for message in (MEDICINE, MEDICINE, EMERGENCY):
        headers = await new_session(chat_client, alert_clinic.slug)
        await ask(chat_client, alert_clinic.slug, headers, message)
    await mailer.drain()

    assert len(outbox) == 2


async def test_no_alert_for_a_question_the_documents_dont_cover(chat_client, alert_clinic, outbox):
    headers = await new_session(chat_client, alert_clinic.slug)
    events = await ask(chat_client, alert_clinic.slug, headers, "Is there parking?")
    await mailer.drain()

    assert events[-1][1]["answer_status"] == "not_in_docs"
    assert outbox == []


async def test_no_alert_without_an_address(chat_client, clinics, outbox):
    _, b = clinics
    use_model(ScriptedModel("no passage contains this", "unused"))
    headers = await new_session(chat_client, b.slug)
    await ask(chat_client, b.slug, headers, EMERGENCY)
    await mailer.drain()
    assert outbox == []


async def test_a_failing_mail_server_does_not_affect_the_patient(
    chat_client, alert_clinic, outbox, monkeypatch
):
    def fail(*_):
        raise OSError("connection refused")

    monkeypatch.setattr(mailer, "send_email", fail)
    headers = await new_session(chat_client, alert_clinic.slug)
    events = await ask(chat_client, alert_clinic.slug, headers, EMERGENCY)
    await mailer.drain()
    assert events[-1][0] == "done"


async def test_owner_sets_and_clears_the_alert_email(client, clinics, signing_key, outbox):
    a, _ = clinics
    owner = auth_headers(signing_key, a.clerk_org_id, "admin")
    url = "/admin/clinic"
    body = (
        await client.patch(url, headers=owner, json={"notification_email": " desk@a.example "})
    ).json()
    assert body["notification_email"] == "desk@a.example"
    assert body["email_configured"] is True
    # Patients never see it
    assert "notification_email" not in (await client.get(f"/c/{a.slug}")).json()
    body = (await client.patch(url, headers=owner, json={"notification_email": ""})).json()
    assert body["notification_email"] is None


# ── Pilot requests ──
@pytest.fixture
async def clean_pilots(owner_engine):
    yield
    async with owner_engine.begin() as conn:
        await conn.execute(text("DELETE FROM pilot_requests"))


async def test_pilot_request_is_saved_and_emailed(
    client, owner_engine, outbox, monkeypatch, clean_pilots
):
    monkeypatch.setattr(get_settings(), "pilot_notify_email", "team@test.example")
    response = await client.post("/pilot-requests", json=PILOT)
    await mailer.drain()

    assert response.status_code == 204, response.text
    [row] = await rows(owner_engine, "SELECT * FROM pilot_requests")
    assert (row.clinic_name, row.contact_name, row.contact, row.doctors, row.message) == (
        "City Clinic",
        "Dr. Sana",
        "+92 300 1234567",
        "2-5",
        "Hello",
    )
    [(to, subject, body)] = outbox
    assert to == "team@test.example"
    assert "City Clinic" in subject and "+92 300 1234567" in body


async def test_pilot_request_is_saved_without_email_set_up(client, owner_engine, clean_pilots):
    response = await client.post("/pilot-requests", json={**PILOT, "message": None})
    assert response.status_code == 204
    assert len(await rows(owner_engine, "SELECT id FROM pilot_requests")) == 1


@pytest.mark.parametrize(
    "change",
    [
        {"clinicName": " "},
        {"contact": "call me"},
        {"contact": "12345"},
        {"doctors": "7"},
        {"message": "x" * 1001},
    ],
)
async def test_invalid_pilot_requests_are_rejected(client, owner_engine, change):
    response = await client.post("/pilot-requests", json={**PILOT, **change})
    assert response.status_code == 422
    assert await rows(owner_engine, "SELECT id FROM pilot_requests") == []


async def test_the_api_role_cannot_read_pilot_requests(app_session):
    with pytest.raises(DBAPIError, match="permission denied"):
        await app_session.execute(text("SELECT * FROM pilot_requests"))


# ── SMTP ──
def test_send_email_uses_starttls_and_a_single_line_subject(monkeypatch):
    calls = []

    class FakeSMTP:
        def __init__(self, host, port, **_):
            calls.append(("connect", host, port))

        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def starttls(self, **_):
            calls.append(("starttls",))

        def login(self, user, _password):
            calls.append(("login", user))

        def send_message(self, message):
            calls.append(("send", message["To"], message["Subject"]))

    settings = get_settings()
    for key, value in {
        "smtp_host": "smtp.test",
        "smtp_port": 587,
        "smtp_from": "Bot <bot@test.example>",
        "smtp_username": "bot",
        "smtp_starttls": True,
    }.items():
        monkeypatch.setattr(settings, key, value)
    monkeypatch.setattr(mailer.smtplib, "SMTP", FakeSMTP)

    mailer.send_email("desk@a.example", "Hi\r\nBcc: x@evil.example", "Body")

    assert calls == [
        ("connect", "smtp.test", 587),
        ("starttls",),
        ("login", "bot"),
        ("send", "desk@a.example", "Hi Bcc: x@evil.example"),
    ]

"""Patient chat sessions: the clinic comes from the URL, the session from a random token."""

import hashlib

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.main import app


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


async def test_unknown_clinic_is_not_found(client):
    assert (await client.get("/c/no-such-clinic")).status_code == 404


async def test_clinic_info_comes_from_the_slug(client, clinics):
    a, _ = clinics
    response = await client.get(f"/c/{a.slug}")
    assert response.status_code == 200
    assert response.json() == {
        "name": "Clinic a",
        "slug": a.slug,
        "default_language": "en",
        "handoff_contact": None,
    }


async def test_clinic_info_includes_the_handoff_contact(client, sample_clinic):
    response = await client.get(f"/c/{sample_clinic.slug}")
    assert response.json()["handoff_contact"] == "0300-0000000"


async def test_session_token_is_stored_only_as_a_hash(client, clinics, owner_engine):
    a, _ = clinics
    response = await client.post(f"/c/{a.slug}/sessions")
    assert response.status_code == 201
    token = response.json()["session_token"]
    assert len(token) >= 40

    async with owner_engine.connect() as conn:
        stored = await conn.scalar(
            text("SELECT session_id FROM conversations WHERE id = :id"),
            {"id": response.json()["conversation_id"]},
        )
    assert stored == hashlib.sha256(token.encode()).hexdigest()
    assert token not in stored


async def test_session_works_only_at_its_own_clinic(client, clinics):
    a, b = clinics
    created = (await client.post(f"/c/{a.slug}/sessions")).json()
    headers = {"X-Session-Token": created["session_token"]}

    own = await client.get(f"/c/{a.slug}/session", headers=headers)
    assert own.status_code == 200
    assert own.json()["conversation_id"] == created["conversation_id"]

    other = await client.get(f"/c/{b.slug}/session", headers=headers)
    assert other.status_code == 404


@pytest.mark.parametrize(
    ("headers", "expected_status"),
    [({}, 401), ({"X-Session-Token": "guessed-token"}, 404)],
)
async def test_missing_or_wrong_session_token(client, clinics, headers, expected_status):
    a, _ = clinics
    response = await client.get(f"/c/{a.slug}/session", headers=headers)
    assert response.status_code == expected_status

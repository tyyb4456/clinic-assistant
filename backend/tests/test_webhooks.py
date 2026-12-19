"""POST /webhooks/clerk: signed membership events keep the users mirror in sync."""

import base64
import json
import os
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from svix.webhooks import Webhook

from app.core.config import get_settings
from tests.chat_helpers import rows
from tests.clerk_tokens import auth_headers

URL = "/webhooks/clerk"
SECRET = "whsec_" + base64.b64encode(secrets.token_bytes(24)).decode()


@pytest.fixture
def webhook_secret():
    os.environ["CLERK_WEBHOOK_SIGNING_SECRET"] = SECRET
    get_settings.cache_clear()
    yield SECRET
    os.environ["CLERK_WEBHOOK_SIGNING_SECRET"] = ""
    get_settings.cache_clear()


def membership_event(kind: str, org_id: str, user_id: str, role="org:member", email=None):
    return {
        "type": f"organizationMembership.{kind}",
        "object": "event",
        "data": {
            "id": f"orgmem_{uuid.uuid4().hex[:8]}",
            "object": "organization_membership",
            "role": role,
            "organization": {"id": org_id, "name": "Some clinic"},
            "public_user_data": {
                "user_id": user_id,
                "identifier": email or f"{user_id}@example.com",
                "first_name": "Test",
            },
        },
    }


def signed(event: dict, secret: str = SECRET, at: datetime | None = None):
    body = json.dumps(event)
    msg_id = f"msg_{uuid.uuid4().hex}"
    timestamp = at or datetime.now(UTC)
    headers = {
        "svix-id": msg_id,
        "svix-timestamp": str(int(timestamp.timestamp())),
        "svix-signature": Webhook(secret).sign(msg_id, timestamp, body),
        "content-type": "application/json",
    }
    return {"content": body, "headers": headers}


async def user_rows(owner_engine, clerk_user_id: str):
    return await rows(
        owner_engine,
        "SELECT clinic_id, role, email, removed_at FROM users WHERE clerk_user_id = :u",
        u=clerk_user_id,
    )


async def test_membership_created_updated_deleted(client, clinics, owner_engine, webhook_secret):
    a, _ = clinics
    user = f"user_{uuid.uuid4().hex[:8]}"

    created = membership_event("created", a.clerk_org_id, user, "org:admin", "dr@clinic.example")
    response = await client.post(URL, **signed(created))
    assert response.status_code == 204, response.text
    [row] = await user_rows(owner_engine, user)
    assert (row.clinic_id, row.role, row.email, row.removed_at) == (
        a.id,
        "owner",
        "dr@clinic.example",
        None,
    )

    response = await client.post(
        URL, **signed(membership_event("updated", a.clerk_org_id, user, "org:member"))
    )
    assert response.status_code == 204
    [row] = await user_rows(owner_engine, user)
    assert row.role == "staff"

    response = await client.post(URL, **signed(membership_event("deleted", a.clerk_org_id, user)))
    assert response.status_code == 204
    [row] = await user_rows(owner_engine, user)
    assert row.removed_at is not None  # kept (documents may point to it), marked removed

    # Added back: the mark goes away
    await client.post(URL, **signed(membership_event("created", a.clerk_org_id, user)))
    [row] = await user_rows(owner_engine, user)
    assert row.removed_at is None


async def test_signing_in_again_clears_removed(
    client, clinics, owner_engine, signing_key, webhook_secret
):
    a, _ = clinics
    user = f"user_{uuid.uuid4().hex[:8]}"
    await client.post(URL, **signed(membership_event("created", a.clerk_org_id, user)))
    await client.post(URL, **signed(membership_event("deleted", a.clerk_org_id, user)))

    # A valid token for the organization means they are a member now
    me = await client.get(
        "/admin/me", headers=auth_headers(signing_key, a.clerk_org_id, "member", sub=user)
    )
    assert me.status_code == 200
    [row] = await user_rows(owner_engine, user)
    assert row.removed_at is None


async def test_an_event_only_touches_its_own_clinic(client, clinics, owner_engine, webhook_secret):
    a, b = clinics
    user = f"user_{uuid.uuid4().hex[:8]}"  # a member of both clinics
    for org in (a.clerk_org_id, b.clerk_org_id):
        await client.post(URL, **signed(membership_event("created", org, user, "org:admin")))

    await client.post(URL, **signed(membership_event("deleted", b.clerk_org_id, user)))

    by_clinic = {r.clinic_id: r for r in await user_rows(owner_engine, user)}
    assert by_clinic[a.id].removed_at is None
    assert by_clinic[b.id].removed_at is not None


async def test_bad_signature_is_rejected(client, clinics, owner_engine, webhook_secret):
    a, _ = clinics
    user = f"user_{uuid.uuid4().hex[:8]}"
    event = membership_event("created", a.clerk_org_id, user)
    other_secret = "whsec_" + base64.b64encode(secrets.token_bytes(24)).decode()

    wrong_key = await client.post(URL, **signed(event, secret=other_secret))
    tampered = signed(event)
    tampered["content"] = tampered["content"].replace("org:member", "org:admin")
    changed_body = await client.post(URL, **tampered)
    unsigned = await client.post(URL, content=json.dumps(event))

    assert [r.status_code for r in (wrong_key, changed_body, unsigned)] == [400, 400, 400]
    assert await user_rows(owner_engine, user) == []


async def test_an_old_event_is_rejected(client, clinics, owner_engine, webhook_secret):
    """A captured request replayed later fails the timestamp check."""
    a, _ = clinics
    user = f"user_{uuid.uuid4().hex[:8]}"
    old = datetime.now(UTC) - timedelta(minutes=10)

    response = await client.post(
        URL, **signed(membership_event("created", a.clerk_org_id, user), at=old)
    )

    assert response.status_code == 400
    assert await user_rows(owner_engine, user) == []


async def test_unknown_organizations_and_other_events_are_accepted_and_ignored(
    client, owner_engine, webhook_secret
):
    user = f"user_{uuid.uuid4().hex[:8]}"
    unknown_org = await client.post(
        URL, **signed(membership_event("created", "org_not_linked", user))
    )
    other_event = await client.post(
        URL, **signed({"type": "user.created", "data": {"id": user}, "object": "event"})
    )

    assert unknown_org.status_code == other_event.status_code == 204
    assert await user_rows(owner_engine, user) == []


async def test_a_malformed_membership_event_is_rejected(client, webhook_secret):
    event = {"type": "organizationMembership.created", "data": {"role": "org:admin"}}
    assert (await client.post(URL, **signed(event))).status_code == 422


async def test_webhook_is_off_without_a_secret(client, clinics):
    a, _ = clinics
    event = membership_event("created", a.clerk_org_id, "user_x")
    assert (await client.post(URL, **signed(event))).status_code == 503

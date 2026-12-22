"""GET/PATCH /admin/clinic: staff read the settings, only the owner changes them."""

import pytest

from tests.chat_helpers import rows
from tests.clerk_tokens import auth_headers

URL = "/admin/clinic"


async def settings_row(owner_engine, clinic_id):
    [row] = await rows(
        owner_engine,
        "SELECT name, slug, default_language, handoff_contact, emergency_message "
        "FROM clinics WHERE id = :c",
        c=clinic_id,
    )
    return row


async def test_staff_can_read_the_settings(client, clinics, signing_key):
    a, _ = clinics
    response = await client.get(URL, headers=auth_headers(signing_key, a.clerk_org_id, "member"))

    assert response.status_code == 200
    assert response.json() == {
        "id": str(a.id),
        "name": "Clinic a",
        "slug": a.slug,
        "default_language": "en",
        "handoff_contact": None,
        "emergency_message": None,
        "notification_email": None,
        "email_configured": False,
    }


async def test_owner_changes_settings_and_patients_see_them(client, clinics, signing_key):
    a, _ = clinics
    owner = auth_headers(signing_key, a.clerk_org_id, "admin")

    response = await client.patch(
        URL,
        headers=owner,
        json={
            "default_language": "roman_ur",
            "handoff_contact": "  0300   1234567 ",
            "emergency_message": "  Jinnah Hospital emergency is 5 minutes away.  ",
        },
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["default_language"] == "roman_ur"
    assert body["handoff_contact"] == "0300 1234567"
    assert body["emergency_message"] == "Jinnah Hospital emergency is 5 minutes away."
    patient_view = (await client.get(f"/c/{a.slug}")).json()
    assert patient_view["handoff_contact"] == "0300 1234567"
    assert patient_view["default_language"] == "roman_ur"

    # Only the fields sent change; an empty string clears one
    cleared = await client.patch(URL, headers=owner, json={"handoff_contact": ""})
    assert cleared.json()["handoff_contact"] is None
    assert cleared.json()["emergency_message"] == "Jinnah Hospital emergency is 5 minutes away."
    assert cleared.json()["default_language"] == "roman_ur"


async def test_staff_cannot_change_settings(client, clinics, signing_key, owner_engine):
    a, _ = clinics
    before = await settings_row(owner_engine, a.id)

    response = await client.patch(
        URL,
        headers=auth_headers(signing_key, a.clerk_org_id, "member"),
        json={"handoff_contact": "0300 1234567"},
    )

    assert response.status_code == 403
    assert await settings_row(owner_engine, a.id) == before


async def test_one_clinics_owner_only_changes_their_own_clinic(
    client, clinics, signing_key, owner_engine
):
    a, b = clinics
    a_before = await settings_row(owner_engine, a.id)

    response = await client.patch(
        URL,
        headers=auth_headers(signing_key, b.clerk_org_id, "admin"),
        json={"handoff_contact": "042 111 222 333"},
    )

    assert response.status_code == 200
    assert response.json()["id"] == str(b.id)
    assert await settings_row(owner_engine, a.id) == a_before
    assert (await settings_row(owner_engine, b.id)).handoff_contact == "042 111 222 333"


@pytest.mark.parametrize(
    "body",
    [
        {"handoff_contact": "call reception"},
        {"handoff_contact": "12345"},  # too few digits
        {"handoff_contact": "+92 300 1234567 891011"},  # too many digits
        {"notification_email": "not an email"},
        {"notification_email": "a@clinic.com, b@clinic.com"},  # one address only
        {"default_language": "fr"},
        {"emergency_message": "x" * 501},
        {"name": "Renamed"},  # not a setting staff can change here
        {"slug": "stolen-slug"},
    ],
)
async def test_invalid_settings_are_rejected(client, clinics, signing_key, owner_engine, body):
    a, _ = clinics
    before = await settings_row(owner_engine, a.id)

    response = await client.patch(
        URL, headers=auth_headers(signing_key, a.clerk_org_id, "admin"), json=body
    )

    assert response.status_code == 422
    assert await settings_row(owner_engine, a.id) == before


async def test_sign_in_required(client):
    assert (await client.get(URL)).status_code == 401
    assert (await client.patch(URL, json={"default_language": "ur"})).status_code == 401

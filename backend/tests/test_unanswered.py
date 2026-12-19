"""GET/PATCH /admin/unanswered: the owner's list of questions the documents don't cover.

Staff can read it, only the owner can change it, and another clinic's entries are 404.
"""

import uuid

import pytest
from sqlalchemy import text

from app.db.session import SessionLocal, set_tenant
from app.services.chat import log_unanswered
from tests.chat_helpers import ask, new_session, rows, use_model
from tests.clerk_tokens import auth_headers
from tests.fakes import ScriptedModel

URL = "/admin/unanswered"


async def add_question(owner_engine, clinic_id, question: str, occurrences: int = 1, **cols):
    values = {"status": "open", "reason": "not_in_docs", **cols}
    async with owner_engine.begin() as conn:
        return await conn.scalar(
            text(
                "INSERT INTO unanswered_questions (clinic_id, question_normalized, "
                "sample_question, reason, occurrences, status) "
                "VALUES (:c, :q, :q, :reason, :n, :status) RETURNING id"
            ),
            {"c": clinic_id, "q": question, "n": occurrences, **values},
        )


async def test_staff_see_their_clinics_open_questions_most_asked_first(
    client, clinics, signing_key, owner_engine
):
    a, b = clinics
    await add_question(owner_engine, a.id, "wheelchair access?", occurrences=5)
    await add_question(owner_engine, a.id, "do you take card?", occurrences=2)
    await add_question(owner_engine, a.id, "old question", occurrences=9, status="ignored")
    await add_question(owner_engine, b.id, "clinic b secret?", occurrences=50)

    response = await client.get(URL, headers=auth_headers(signing_key, a.clerk_org_id, "member"))

    assert response.status_code == 200
    listed = [(q["sample_question"], q["occurrences"]) for q in response.json()]
    # The seeded 'Parking?' (1) comes last; ignored and clinic B's are left out
    assert listed == [("wheelchair access?", 5), ("do you take card?", 2), ("Parking?", 1)]

    every = await client.get(
        URL, params={"status": "all"}, headers=auth_headers(signing_key, a.clerk_org_id)
    )
    assert {q["sample_question"] for q in every.json()} == {
        "wheelchair access?",
        "do you take card?",
        "old question",
        "Parking?",
    }


async def test_a_question_asked_three_times_is_one_entry(
    client, sample_clinic, signing_key, owner_engine
):
    org_id = f"org_sample_{uuid.uuid4().hex[:8]}"
    async with owner_engine.begin() as conn:
        await conn.execute(
            text("UPDATE clinics SET clerk_org_id = :o WHERE id = :c"),
            {"o": org_id, "c": sample_clinic.id},
        )
    use_model(ScriptedModel(keyword="no passage contains this"))
    # Three patients, slightly different spelling: one entry
    for message in (
        "Is there a pharmacy inside?",
        "is there a PHARMACY inside",
        "Is there a pharmacy inside",
    ):
        headers = await new_session(client, sample_clinic.slug)
        events = await ask(client, sample_clinic.slug, headers, message)
        assert events[-1][1]["answer_status"] == "not_in_docs"

    response = await client.get(URL, headers=auth_headers(signing_key, org_id, "member"))

    matching = [q for q in response.json() if "pharmacy" in q["sample_question"].lower()]
    assert len(matching) == 1
    assert matching[0]["occurrences"] == 3
    assert matching[0]["reason"] == "not_in_docs"
    assert matching[0]["sample_question"] == "Is there a pharmacy inside?"  # the first asking


async def test_owner_resolves_with_the_document_that_answers_it(
    client, clinics, signing_key, owner_engine
):
    a, _ = clinics
    question_id = await add_question(owner_engine, a.id, "evening timings?")
    owner = auth_headers(signing_key, a.clerk_org_id, "admin")

    response = await client.patch(
        f"{URL}/{question_id}",
        headers=owner,
        json={"status": "resolved", "resolved_by_document_id": str(a.document_id)},
    )

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["status"] == "resolved"
    assert body["resolved_by_document_id"] == str(a.document_id)
    assert body["resolved_by_document_title"] == "Fees"
    open_now = await client.get(URL, headers=owner)
    assert str(question_id) not in {q["id"] for q in open_now.json()}
    resolved = await client.get(URL, params={"status": "resolved"}, headers=owner)
    assert [q["resolved_by_document_title"] for q in resolved.json()] == ["Fees"]

    # Reopen: the link to the document goes away
    reopened = await client.patch(f"{URL}/{question_id}", headers=owner, json={"status": "open"})
    assert reopened.json()["status"] == "open"
    assert reopened.json()["resolved_by_document_id"] is None


@pytest.mark.parametrize("new_status", ["resolved", "ignored"])
async def test_staff_cannot_resolve_or_ignore(
    client, clinics, signing_key, owner_engine, new_status
):
    a, _ = clinics
    question_id = await add_question(owner_engine, a.id, "staff try?")

    response = await client.patch(
        f"{URL}/{question_id}",
        headers=auth_headers(signing_key, a.clerk_org_id, "member"),
        json={"status": new_status},
    )

    assert response.status_code == 403
    [row] = await rows(
        owner_engine, "SELECT status FROM unanswered_questions WHERE id = :id", id=question_id
    )
    assert row.status == "open"


async def test_another_clinics_question_is_not_found(client, clinics, signing_key, owner_engine):
    a, b = clinics
    question_id = await add_question(owner_engine, a.id, "a only?")

    response = await client.patch(
        f"{URL}/{question_id}",
        headers=auth_headers(signing_key, b.clerk_org_id, "admin"),
        json={"status": "ignored"},
    )

    assert response.status_code == 404
    [row] = await rows(
        owner_engine, "SELECT status FROM unanswered_questions WHERE id = :id", id=question_id
    )
    assert row.status == "open"


async def test_cannot_link_another_clinics_document(client, clinics, signing_key, owner_engine):
    a, b = clinics
    question_id = await add_question(owner_engine, b.id, "b question?")

    response = await client.patch(
        f"{URL}/{question_id}",
        headers=auth_headers(signing_key, b.clerk_org_id, "admin"),
        json={"status": "resolved", "resolved_by_document_id": str(a.document_id)},
    )

    assert response.status_code == 422
    [row] = await rows(
        owner_engine,
        "SELECT status, resolved_by_document_id FROM unanswered_questions WHERE id = :id",
        id=question_id,
    )
    assert (row.status, row.resolved_by_document_id) == ("open", None)


async def test_a_document_can_only_be_linked_when_resolving(client, clinics, signing_key):
    a, _ = clinics
    response = await client.patch(
        f"{URL}/{uuid.uuid4()}",
        headers=auth_headers(signing_key, a.clerk_org_id, "admin"),
        json={"status": "ignored", "resolved_by_document_id": str(a.document_id)},
    )
    assert response.status_code == 422


async def test_sign_in_required(client, clinics):
    assert (await client.get(URL)).status_code == 401
    assert (await client.patch(f"{URL}/{uuid.uuid4()}", json={"status": "open"})).status_code == 401


async def test_a_resolved_question_asked_again_reopens(clinics, owner_engine):
    a, _ = clinics
    resolved = await add_question(owner_engine, a.id, "x-ray on sunday", status="resolved")
    ignored = await add_question(owner_engine, a.id, "free parking", status="ignored")
    async with owner_engine.begin() as conn:
        await conn.execute(
            text("UPDATE unanswered_questions SET resolved_by_document_id = :d WHERE id = :id"),
            {"d": a.document_id, "id": resolved},
        )

    async with SessionLocal() as session:
        await set_tenant(session, a.id)
        await log_unanswered(session, a.id, "X-ray on Sunday?", reason="not_in_docs")
        await log_unanswered(session, a.id, "Free parking", reason="not_in_docs")
        await session.commit()

    found = {
        r.id: r
        for r in await rows(
            owner_engine,
            "SELECT id, status, occurrences, resolved_by_document_id "
            "FROM unanswered_questions WHERE id IN (:r, :i)",
            r=resolved,
            i=ignored,
        )
    }
    assert (found[resolved].status, found[resolved].occurrences) == ("open", 2)
    assert found[resolved].resolved_by_document_id is None
    assert (found[ignored].status, found[ignored].occurrences) == ("ignored", 2)

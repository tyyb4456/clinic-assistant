"""Opening a source of an answer: the cited passages and the original file.

The point of most of these is who must NOT get a document.
"""

import uuid

import pytest
from sqlalchemy import text

from tests.chat_helpers import ask, new_session, use_model
from tests.conftest import SAMPLE_DIR
from tests.fakes import ScriptedModel, ingest

FEE_ANSWER = "Dr. Ahmed Raza's first visit fee is Rs 2,000."


async def cited_fee_answer(client, slug) -> tuple[dict, dict]:
    """(session headers, the `done` event) of an answer that cites the fee list."""
    use_model(ScriptedModel("2,000", FEE_ANSWER))
    headers = await new_session(client, slug)
    done = (await ask(client, slug, headers, "What is Dr. Ahmed's fee?"))[-1][1]
    assert done["citations"]
    return headers, done


def url(slug, message_id, document_id) -> str:
    return f"/c/{slug}/messages/{message_id}/sources/{document_id}"


async def test_a_source_shows_the_cited_passages(chat_client, sample_clinic):
    slug = sample_clinic.slug
    headers, done = await cited_fee_answer(chat_client, slug)
    document_id = done["citations"][0]["document_id"]

    response = await chat_client.get(url(slug, done["message_id"], document_id), headers=headers)

    assert response.status_code == 200, response.text
    body = response.json()
    assert body["document_title"] == "Fee Schedule"
    assert body["original_filename"] == "fees.pdf"
    assert body["mime_type"] == "application/pdf"
    cited = [c for c in done["citations"] if c["document_id"] == document_id]
    assert [p["chunk_id"] for p in body["passages"]] == [c["chunk_id"] for c in cited]
    assert all("2,000" in p["content"] for p in body["passages"])
    assert "storage_path" not in body


async def test_the_original_file_is_served(chat_client, sample_clinic):
    slug = sample_clinic.slug
    headers, done = await cited_fee_answer(chat_client, slug)
    source = url(slug, done["message_id"], done["citations"][0]["document_id"])

    response = await chat_client.get(f"{source}/file", headers=headers)

    assert response.status_code == 200
    assert response.content == (SAMPLE_DIR / "fees.pdf").read_bytes()
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"] == 'inline; filename="fees.pdf"'
    assert response.headers["cache-control"] == "private, no-store"


@pytest.mark.parametrize("suffix", ["", "/file"])
async def test_only_the_session_that_got_the_answer_can_open_it(
    chat_client, sample_clinic, clinics, suffix
):
    slug = sample_clinic.slug
    headers, done = await cited_fee_answer(chat_client, slug)
    source = url(slug, done["message_id"], done["citations"][0]["document_id"]) + suffix

    assert (await chat_client.get(source)).status_code == 401
    stranger = await new_session(chat_client, slug)
    assert (await chat_client.get(source, headers=stranger)).status_code == 404
    # The same session token under another clinic's address
    a, _ = clinics
    other = source.replace(slug, a.slug)
    assert (await chat_client.get(other, headers=headers)).status_code == 404


@pytest.mark.parametrize("suffix", ["", "/file"])
async def test_a_document_the_answer_does_not_cite_is_not_found(chat_client, sample_clinic, suffix):
    slug = sample_clinic.slug
    headers, done = await cited_fee_answer(chat_client, slug)
    cited = {c["document_id"] for c in done["citations"]}
    uncited = next(d for d in sample_clinic.documents.values() if str(d) not in cited)

    for document_id in (uncited, uuid.uuid4()):
        source = url(slug, done["message_id"], document_id) + suffix
        assert (await chat_client.get(source, headers=headers)).status_code == 404


async def test_a_removed_document_is_gone_and_a_lost_file_is_not_found(
    chat_client, owner_engine, clinics
):
    a, _ = clinics
    data = (SAMPLE_DIR / "fees.pdf").read_bytes()
    document_id = (await ingest(a.id, {"fees.pdf": ("Fee list", "fees", data)}))["fees.pdf"]
    headers, done = await cited_fee_answer(chat_client, a.slug)
    source = url(a.slug, done["message_id"], document_id)
    assert (await chat_client.get(source, headers=headers)).status_code == 200

    async def set_document(assignment: str) -> None:
        async with owner_engine.begin() as conn:
            await conn.execute(
                text(f"UPDATE documents SET {assignment} WHERE id = :d"), {"d": document_id}
            )

    await set_document("storage_path = 'nowhere/missing.pdf'")
    assert (await chat_client.get(source, headers=headers)).status_code == 200
    assert (await chat_client.get(f"{source}/file", headers=headers)).status_code == 404

    await set_document("is_active = false")
    assert (await chat_client.get(source, headers=headers)).status_code == 410
    assert (await chat_client.get(f"{source}/file", headers=headers)).status_code == 410

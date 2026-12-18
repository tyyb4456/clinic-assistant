"""Hybrid search over the sample clinic: right chunk first, only active chunks, one clinic.

Embeddings are a bag-of-words fake (tests/fakes.py), so these tests check the SQL (both
search sides, RRF, filters and isolation), not the quality of Gemini's vectors.
"""

import pytest
from sqlalchemy import text

from app.db.session import set_tenant
from app.services.retrieval.hybrid import hybrid_search, keyword_query
from tests.fakes import embed, ingest


async def search(session, clinic_id, question, **kwargs):
    await set_tenant(session, clinic_id)
    return await hybrid_search(session, clinic_id, question, embed(question), **kwargs)


async def test_consultation_fee_finds_the_fee_chunk(app_session, sample_clinic):
    results = await search(app_session, sample_clinic.id, "consultation fee")
    assert results[0].document_id == sample_clinic.documents["fees.pdf"]
    assert results[0].document_title == "Fee Schedule"


async def test_doctor_fee_question_finds_the_fee_table_row(app_session, sample_clinic):
    results = await search(app_session, sample_clinic.id, "Dr. Ahmed Raza first visit fee")
    assert results[0].section_title == "Consultation Fees"
    assert "Dr. Ahmed Raza | General Physician | Rs 2,000 | Rs 1,000" in results[0].content


async def test_fasting_for_sugar_test_finds_the_test_prep_chunk(app_session, sample_clinic):
    results = await search(app_session, sample_clinic.id, "fasting for sugar test")
    assert results[0].document_id == sample_clinic.documents["test_preparation.pdf"]
    assert "8 to 10 hours" in results[0].content


async def test_urdu_question_finds_the_urdu_faq(app_session, sample_clinic):
    results = await search(app_session, sample_clinic.id, "ڈاکٹر احمد رضا کی فیس کتنی ہے؟")
    assert results[0].document_id == sample_clinic.documents["faq_ur.txt"]


async def test_results_are_ranked_and_limited(app_session, sample_clinic):
    results = await search(app_session, sample_clinic.id, "doctor timings fee", top_k=3)
    assert len(results) == 3
    scores = [r.score for r in results]
    assert scores == sorted(scores, reverse=True)
    assert all(r.page_number is None or r.page_number >= 1 for r in results)


async def test_inactive_chunks_are_never_returned(app_session, sample_clinic, owner_engine):
    fees = sample_clinic.documents["fees.pdf"]
    sql = "UPDATE {} SET is_active = :on WHERE {} = :id"
    try:
        async with owner_engine.begin() as conn:
            await conn.execute(text(sql.format("chunks", "document_id")), {"on": False, "id": fees})
        results = await search(app_session, sample_clinic.id, "consultation fee")
        assert results
        assert fees not in {r.document_id for r in results}
    finally:
        async with owner_engine.begin() as conn:
            await conn.execute(text(sql.format("chunks", "document_id")), {"on": True, "id": fees})


async def test_only_the_given_clinic_is_searched(app_session, sample_clinic, clinics):
    a, _ = clinics
    # Clinic A also has a chunk "Consultation fee Rs 2000"; it must not show up
    results = await search(app_session, sample_clinic.id, "Consultation fee Rs 2000")
    assert results
    assert a.chunk_id not in {r.id for r in results}


async def test_session_of_another_clinic_finds_nothing(app_session, sample_clinic, clinics):
    """Row-level security: even with the right clinic_id in the query, a session scoped to
    another clinic sees none of its chunks."""
    a, _ = clinics
    await set_tenant(app_session, a.id)
    results = await hybrid_search(
        app_session, sample_clinic.id, "consultation fee", embed("consultation fee")
    )
    assert results == []


async def test_next_question_uses_the_replaced_fee_list(app_session, owner_engine):
    async with owner_engine.begin() as conn:
        clinic_id = await conn.scalar(
            text("INSERT INTO clinics (name, slug) VALUES ('R', 'replace-test') RETURNING id")
        )
    try:
        old = await ingest(
            clinic_id,
            {"fees.txt": ("Fees", "fees", b"Fees\nDr. Ahmed Raza consultation fee: Rs 2,000")},
        )
        before = await search(app_session, clinic_id, "consultation fee")
        assert "Rs 2,000" in before[0].content
        await app_session.commit()

        new = await ingest(
            clinic_id,
            {"fees-2027.txt": ("Fees", "fees", b"Fees\nDr. Ahmed Raza consultation fee: Rs 2,500")},
            replaces={"fees-2027.txt": old["fees.txt"]},
        )
        after = await search(app_session, clinic_id, "consultation fee")
        assert [r.document_id for r in after] == [new["fees-2027.txt"]]
        assert "Rs 2,500" in after[0].content
    finally:
        async with owner_engine.begin() as conn:
            await conn.execute(text("DELETE FROM clinics WHERE id = :id"), {"id": clinic_id})


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        ("What is Dr. Ahmed's fee?", "dr | ahmed | fee"),
        ("doctor sahab kab aate hain?", "doctor | sahab | aate"),
        ("fee fee FEE", "fee"),
        ("ڈاکٹر کی فیس", "ڈاکٹر | کی | فیس"),
        ("what is it?", ""),
        ("'; DROP TABLE chunks; -- | & !", "drop | table | chunks"),
    ],
)
def test_keyword_query(question, expected):
    assert keyword_query(question) == expected

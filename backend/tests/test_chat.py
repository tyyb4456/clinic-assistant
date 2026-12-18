"""POST /c/{slug}/chat: SSE stream, saved messages and citations, the unanswered log.

The LLM and the embedder are fakes; the graph, retrieval SQL and database writes are real.
"""

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

from app.api.chat import require_llm, require_query_embedder
from app.main import app
from app.services.chat import mask_identifiers, normalize_question
from app.services.llm import LLMClient
from tests.fakes import BagOfWordsEmbedder, FakeChatModel, grade_reply, parse_sse

FEE_ANSWER = "Dr. Ahmed Raza's first visit fee is Rs 2,000."


class ScriptedModel(FakeChatModel):
    """Grades by keyword, then answers with a fixed text."""

    def __init__(self, keyword: str, answer: str = FEE_ANSWER, **kwargs) -> None:
        super().__init__(
            lambda prompt: grade_reply(prompt, keyword) if '"relevant"' in prompt else answer,
            **kwargs,
        )


@pytest.fixture
async def chat_client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


def use_model(model: FakeChatModel) -> None:
    llm = LLMClient([("fake-model", model)], prices={"fake-model": (1.0, 2.0)})
    app.dependency_overrides[require_llm] = lambda: llm
    app.dependency_overrides[require_query_embedder] = BagOfWordsEmbedder


async def new_session(client, slug) -> dict:
    response = await client.post(f"/c/{slug}/sessions")
    return {"X-Session-Token": response.json()["session_token"]}


async def ask(client, slug, headers, message: str):
    response = await client.post(f"/c/{slug}/chat", headers=headers, json={"message": message})
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/event-stream")
    return parse_sse(response.text)


async def rows(owner_engine, sql: str, **params) -> list:
    async with owner_engine.connect() as conn:
        return (await conn.execute(text(sql), params)).all()


async def test_fee_question_is_answered_with_a_citation(chat_client, sample_clinic, owner_engine):
    use_model(ScriptedModel(keyword="2,000"))
    headers = await new_session(chat_client, sample_clinic.slug)

    events = await ask(chat_client, sample_clinic.slug, headers, "What is Dr. Ahmed's fee?")

    kinds = [kind for kind, _ in events]
    assert kinds[-1] == "done" and set(kinds[:-1]) == {"token"}
    streamed = "".join(data["text"] for kind, data in events if kind == "token")
    done = events[-1][1]
    assert streamed == done["content"] == FEE_ANSWER
    assert done["answer_status"] == "answered"
    assert done["citations"]
    assert all(c["document_title"] == "Fee Schedule" for c in done["citations"])
    assert done["citations"][0]["document_id"] == str(sample_clinic.documents["fees.pdf"])

    [message] = await rows(
        owner_engine,
        "SELECT clinic_id, role, content, answer_status, model, input_tokens, output_tokens, "
        "cost_usd, latency_ms FROM messages WHERE id = :id",
        id=done["message_id"],
    )
    assert message.clinic_id == sample_clinic.id
    assert (message.role, message.content, message.answer_status) == (
        "assistant",
        FEE_ANSWER,
        "answered",
    )
    assert message.model == "fake-model"
    assert message.input_tokens > 0 and message.output_tokens > 0  # grade + answer calls
    assert message.cost_usd > 0
    assert message.latency_ms >= 0

    citations = await rows(
        owner_engine,
        "SELECT chunk_id, rank, score FROM message_citations WHERE message_id = :id ORDER BY rank",
        id=done["message_id"],
    )
    assert [str(c.chunk_id) for c in citations] == [c["chunk_id"] for c in done["citations"]]
    assert all(c.score > 0 for c in citations)

    history = await rows(
        owner_engine,
        "SELECT m.role FROM messages m JOIN conversations c ON c.id = m.conversation_id "
        "WHERE m.clinic_id = :clinic AND c.id = (SELECT conversation_id FROM messages "
        "WHERE id = :id) ORDER BY m.created_at",
        clinic=sample_clinic.id,
        id=done["message_id"],
    )
    assert [r.role for r in history] == ["user", "assistant"]


async def test_answer_prompt_contains_only_the_relevant_passages(chat_client, sample_clinic):
    model = ScriptedModel(keyword="8 to 10 hours", answer="Fast for 8 to 10 hours.")
    use_model(model)
    headers = await new_session(chat_client, sample_clinic.slug)

    await ask(chat_client, sample_clinic.slug, headers, "fasting for sugar test")

    grade_prompt, answer_prompt = model.prompts
    assert "fasting for sugar test" in grade_prompt
    assert "8 to 10 hours" in answer_prompt
    assert "Sample Clinic" in answer_prompt  # system prompt names the clinic
    assert "Rs 2,000" not in answer_prompt


async def test_uncovered_question_is_logged_and_counted(chat_client, sample_clinic, owner_engine):
    use_model(ScriptedModel(keyword="no passage contains this"))
    headers = await new_session(chat_client, sample_clinic.slug)

    first = await ask(chat_client, sample_clinic.slug, headers, "Do you have car parking?")
    again = await ask(chat_client, sample_clinic.slug, headers, "  do you have CAR parking ")

    for events in (first, again):
        done = events[-1][1]
        assert done["answer_status"] == "not_in_docs"
        assert done["citations"] == []
        assert "don't have that information" in done["content"]
        assert "0300-0000000" in done["content"]  # the clinic's handoff contact

    [logged] = await rows(
        owner_engine,
        "SELECT question_normalized, sample_question, reason, occurrences, status "
        "FROM unanswered_questions WHERE clinic_id = :c",
        c=sample_clinic.id,
    )
    assert logged.question_normalized == "do you have car parking"
    assert logged.sample_question == "Do you have car parking?"
    assert (logged.reason, logged.occurrences, logged.status) == ("not_in_docs", 2, "open")


async def test_llm_failure_sends_an_error_event(chat_client, sample_clinic, owner_engine):
    use_model(ScriptedModel(keyword="x", fail=RuntimeError("401 Invalid API key")))
    headers = await new_session(chat_client, sample_clinic.slug)

    events = await ask(chat_client, sample_clinic.slug, headers, "What are the timings?")

    assert [kind for kind, _ in events] == ["error"]
    assert "401" not in events[0][1]["detail"]  # no internal details for patients
    saved = await rows(
        owner_engine,
        "SELECT role FROM messages WHERE clinic_id = :c AND content = 'What are the timings?'",
        c=sample_clinic.id,
    )
    assert [r.role for r in saved] == ["user"]


async def test_chat_needs_this_clinics_session(chat_client, sample_clinic, clinics):
    use_model(ScriptedModel(keyword="x"))
    a, _ = clinics
    url = f"/c/{sample_clinic.slug}/chat"
    body = {"message": "fee?"}

    assert (await chat_client.post(url, json=body)).status_code == 401
    other_clinic = await new_session(chat_client, a.slug)
    assert (await chat_client.post(url, json=body, headers=other_clinic)).status_code == 404
    assert (await chat_client.post("/c/nope/chat", json=body)).status_code == 404


@pytest.mark.parametrize("message", ["", "   ", "x" * 1001])
async def test_message_must_be_sensible(chat_client, sample_clinic, message):
    use_model(ScriptedModel(keyword="x"))
    headers = await new_session(chat_client, sample_clinic.slug)
    response = await chat_client.post(
        f"/c/{sample_clinic.slug}/chat", headers=headers, json={"message": message}
    )
    assert response.status_code == 422


async def test_chat_unavailable_without_llm_key(chat_client, sample_clinic):
    app.dependency_overrides[require_query_embedder] = BagOfWordsEmbedder
    headers = await new_session(chat_client, sample_clinic.slug)
    response = await chat_client.post(
        f"/c/{sample_clinic.slug}/chat", headers=headers, json={"message": "fee?"}
    )
    assert response.status_code == 503


@pytest.mark.parametrize(
    ("question", "expected"),
    [
        ("  What is the FEE?? ", "what is the fee"),
        ("Fees   kitni hai؟", "fees kitni hai"),
        ("Call me at 0300-1234567", "call me at [phone]"),
        ("My CNIC is 35202-1234567-1.", "my cnic is [cnic]"),
        ("+92 300 1234567 pe call karein", "[phone] pe call karein"),
    ],
)
def test_normalize_question(question, expected):
    assert normalize_question(question) == expected


def test_mask_keeps_ordinary_numbers():
    text = "Fee Rs 2,000, fast 8 to 10 hours"
    assert mask_identifiers(text) == text

"""GET /c/{slug}/messages: the patient's own conversation, so the chat survives a reload."""

from tests.chat_helpers import ask, new_session, use_model
from tests.fakes import ScriptedModel

FEE_ANSWER = "Dr. Ahmed Raza's first visit fee is Rs 2,000."


async def history(client, slug, headers):
    response = await client.get(f"/c/{slug}/messages", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_new_session_has_no_messages(chat_client, sample_clinic):
    headers = await new_session(chat_client, sample_clinic.slug)
    assert await history(chat_client, sample_clinic.slug, headers) == []


async def test_history_matches_what_was_streamed(chat_client, sample_clinic):
    use_model(ScriptedModel("2,000", FEE_ANSWER))
    headers = await new_session(chat_client, sample_clinic.slug)
    events = await ask(chat_client, sample_clinic.slug, headers, "What is Dr. Ahmed's fee?")
    done = events[-1][1]

    question, answer = await history(chat_client, sample_clinic.slug, headers)

    assert question["role"] == "user"
    assert question["content"] == "What is Dr. Ahmed's fee?"
    assert question["language"] == "en"
    assert question["answer_status"] is None
    assert question["citations"] == []

    assert answer["id"] == done["message_id"]
    assert answer["role"] == "assistant"
    assert answer["content"] == done["content"] == FEE_ANSWER
    for key in ("answer_status", "intent", "language", "citations"):
        assert answer[key] == done[key], key
    assert answer["created_at"] >= question["created_at"]


async def test_turns_come_back_in_order(chat_client, sample_clinic):
    use_model(ScriptedModel("no passage contains this", "unused"))
    headers = await new_session(chat_client, sample_clinic.slug)
    await ask(chat_client, sample_clinic.slug, headers, "Do you have parking?")
    await ask(chat_client, sample_clinic.slug, headers, "I have chest pain")  # keyword handoff

    messages = await history(chat_client, sample_clinic.slug, headers)

    assert [(m["role"], m["answer_status"]) for m in messages] == [
        ("user", None),
        ("assistant", "not_in_docs"),
        ("user", None),
        ("assistant", "handed_off"),
    ]
    assert messages[0]["content"] == "Do you have parking?"
    assert messages[3]["intent"] == "emergency"
    assert all(m["citations"] == [] for m in messages)


async def test_sessions_see_only_their_own_messages(chat_client, sample_clinic):
    use_model(ScriptedModel("2,000", FEE_ANSWER))
    mine = await new_session(chat_client, sample_clinic.slug)
    theirs = await new_session(chat_client, sample_clinic.slug)
    await ask(chat_client, sample_clinic.slug, theirs, "What is Dr. Ahmed's fee?")

    assert await history(chat_client, sample_clinic.slug, mine) == []
    assert len(await history(chat_client, sample_clinic.slug, theirs)) == 2


async def test_history_needs_this_clinics_session(chat_client, sample_clinic, clinics):
    a, _ = clinics
    url = f"/c/{sample_clinic.slug}/messages"

    assert (await chat_client.get(url)).status_code == 401
    assert (await chat_client.get(url, headers={"X-Session-Token": "guessed"})).status_code == 404
    other_clinic = await new_session(chat_client, a.slug)
    assert (await chat_client.get(url, headers=other_clinic)).status_code == 404
    assert (await chat_client.get("/c/nope/messages", headers=other_clinic)).status_code == 404

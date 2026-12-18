"""Helpers for tests that talk to POST /c/{slug}/chat (use with the chat_client fixture)."""

from sqlalchemy import text

from app.api.chat import require_llm, require_query_embedder
from app.main import app
from app.services.llm import LLMClient
from tests.fakes import BagOfWordsEmbedder, FakeChatModel, parse_sse


def use_model(model: FakeChatModel, embedder: BagOfWordsEmbedder | None = None) -> None:
    llm = LLMClient([("fake-model", model)], prices={"fake-model": (1.0, 2.0)})
    app.dependency_overrides[require_llm] = lambda: llm
    the_embedder = embedder or BagOfWordsEmbedder()
    app.dependency_overrides[require_query_embedder] = lambda: the_embedder


async def new_session(client, slug) -> dict:
    response = await client.post(f"/c/{slug}/sessions")
    return {"X-Session-Token": response.json()["session_token"]}


async def ask(client, slug, headers, message: str):
    response = await client.post(f"/c/{slug}/chat", headers=headers, json={"message": message})
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/event-stream")
    return parse_sse(response.text)


def streamed_text(events) -> str:
    return "".join(data["text"] for kind, data in events if kind == "token")


async def rows(owner_engine, sql: str, **params) -> list:
    async with owner_engine.connect() as conn:
        return (await conn.execute(text(sql), params)).all()

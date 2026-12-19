"""Hybrid search with the question as written and, for Urdu and Roman Urdu, its English
rewrite from safety_check, so "fees kitni hai" also finds an English fee list."""

import asyncio

from langgraph.runtime import Runtime

from app.agents.state import ChatDeps, ChatState
from app.db.session import set_tenant
from app.services.retrieval.hybrid import hybrid_search, merge_results


def search_queries(state: ChatState) -> list[str]:
    queries = [state["question"]]
    english = state.get("english_question")
    if english and english.casefold() != state["question"].casefold():
        queries.append(english)
    return queries


async def retrieve(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    deps = runtime.context
    queries = search_queries(state)
    vectors = await asyncio.gather(*(deps.embedder.embed_query(q) for q in queries))
    # A short session of its own: no transaction stays open while the LLM is answering
    async with deps.session_factory() as session:
        await set_tenant(session, deps.clinic_id)
        rankings = [
            await hybrid_search(session, deps.clinic_id, query, vector, top_k=deps.top_k)
            for query, vector in zip(queries, vectors, strict=True)
        ]
    if len(rankings) == 1:
        return {"retrieved": rankings[0]}
    return {"retrieved": merge_results(*rankings, top_k=deps.top_k)}

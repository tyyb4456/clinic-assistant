from langgraph.runtime import Runtime

from app.agents.state import ChatDeps, ChatState
from app.db.session import set_tenant
from app.services.retrieval.hybrid import hybrid_search


async def retrieve(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    deps = runtime.context
    vector = await deps.embedder.embed_query(state["question"])
    # A short session of its own: no transaction stays open while the LLM is answering
    async with deps.session_factory() as session:
        await set_tenant(session, deps.clinic_id)
        chunks = await hybrid_search(session, deps.clinic_id, state["question"], vector)
    return {"retrieved": chunks}

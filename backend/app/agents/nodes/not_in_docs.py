"""An honest "I don't have that", in the patient's language. The question is logged for the
owner by the chat service, in the same transaction that saves the reply."""

from langgraph.runtime import Runtime

from app.agents.state import ChatDeps, ChatState


async def not_in_docs(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    deps = runtime.context
    language = state.get("language", deps.default_language)
    answer = deps.replies.get(
        "not_in_docs",
        language,
        contact_line=deps.replies.contact_line(language, deps.handoff_contact),
    )
    runtime.stream_writer({"token": answer})
    return {"answer": answer, "answer_status": "not_in_docs", "context": []}

"""A greeting, thanks or goodbye: a fixed reply saying what the assistant can help with.

No retrieval and no entry in unanswered_questions ("hello" is not a gap in the documents).
"""

from langgraph.runtime import Runtime

from app.agents.state import ChatDeps, ChatState


async def smalltalk(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    deps = runtime.context
    language = state.get("language", deps.default_language)
    answer = deps.replies.get("smalltalk", language, clinic_name=deps.clinic_name)
    runtime.stream_writer({"token": answer})
    return {"answer": answer, "answer_status": "answered", "context": []}

"""An honest "I don't have that". The question is logged for the owner by the chat service,
in the same transaction that saves the reply."""

from langgraph.runtime import Runtime

from app.agents.state import ChatDeps, ChatState
from app.prompts import render


async def not_in_docs(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    deps = runtime.context
    if deps.handoff_contact:
        contact_line = f"Please contact the clinic staff at {deps.handoff_contact}."
    else:
        contact_line = "Please ask the clinic staff."
    answer = render(deps.prompts.not_in_docs, contact_line=contact_line)
    runtime.stream_writer({"token": answer})
    return {"answer": answer, "answer_status": "not_in_docs", "context": []}

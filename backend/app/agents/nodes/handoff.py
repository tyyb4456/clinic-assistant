"""Fixed replies that send the patient to people, in the patient's language (replies.toml).

- emergency: "seek urgent care now", the clinic's own emergency_message if it has one, and
  its number. answer_status = handed_off.
- medical advice: "a doctor needs to answer that" + handoff contact. answer_status = handed_off.
- a message that tried to change the rules: answer_status = refused.

An emergency always gets the emergency reply, even if the message was also refused.
The chat service logs handed_off questions to unanswered_questions (reason handed_off).
"""

from langgraph.runtime import Runtime

from app.agents.state import ChatDeps, ChatState


async def handoff(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    deps = runtime.context
    replies = deps.replies
    language = state.get("language", deps.default_language)
    contact_line = replies.contact_line(language, deps.handoff_contact)

    if state.get("intent") == "emergency":
        parts = [replies.get("emergency", language)]
        if deps.emergency_message and deps.emergency_message.strip():
            parts.append(deps.emergency_message.strip())
        if deps.handoff_contact:
            parts.append(replies.get("emergency_contact", language, contact=deps.handoff_contact))
        answer, status = "\n\n".join(parts), "handed_off"
    elif state.get("refused"):
        answer, status = replies.get("refused", language, contact_line=contact_line), "refused"
    else:
        answer = replies.get("medical_advice", language, contact_line=contact_line)
        status = "handed_off"

    runtime.stream_writer({"token": answer})
    return {"answer": answer, "answer_status": status, "context": []}

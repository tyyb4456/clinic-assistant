from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.runtime import Runtime

from app.agents.nodes.passages import LANGUAGE_NAMES, english_hint, format_passages
from app.agents.state import ChatDeps, ChatState
from app.prompts import render


async def generate_answer(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    deps = runtime.context
    messages = [
        SystemMessage(render(deps.prompts.system, clinic_name=deps.clinic_name)),
        HumanMessage(
            render(
                deps.prompts.answer,
                question=state["question"],
                english=english_hint(state),
                language_name=LANGUAGE_NAMES[state.get("language", deps.default_language)],
                passages=format_passages(state["context"]),
            )
        ),
    ]
    result = await deps.llm.complete(
        messages, purpose="answer", on_token=lambda piece: runtime.stream_writer({"token": piece})
    )
    return {"answer": result.text, "answer_status": "answered", "llm_calls": [result.call]}

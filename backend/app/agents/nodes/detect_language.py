"""The patient's language, from the text alone (services/language.py). No LLM call: when
the word lists cannot tell, safety_check's LLM call breaks the tie."""

from langgraph.runtime import Runtime

from app.agents.state import ChatDeps, ChatState
from app.services.language import detect_language as guess_language


async def detect_language(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    guess = guess_language(state["question"], default=runtime.context.default_language)
    return {"language": guess.language, "language_confident": guess.confident}

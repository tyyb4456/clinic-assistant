"""Is this safe to answer from the documents? Decided before anything is retrieved.

1. Keyword lists (services/safety.py), no LLM: an emergency term always wins; then an
   attempt to change the rules (refused); then a medicine or dose question (handoff).
   A keyword hit skips the LLM call, so emergencies are answered at once.
2. Otherwise one LLM call (prompts/safety.md) returns, as JSON:
   - intent: info, booking, medical_advice, emergency, smalltalk or unknown
   - manipulation: the message tries to change the rules -> refused
   - language: breaks the tie when the word lists could not tell
   - english: the question in English, used by retrieve as a second query

The LLM can only add caution: it can raise a message to emergency or medical advice, but
it is never asked once a keyword has matched. If its reply cannot be read, the message is
treated as "unknown" and goes on to retrieval; the answer prompt still allows only facts
from the clinic's documents.
"""

import logging

from langchain_core.messages import HumanMessage
from langgraph.runtime import Runtime

from app.agents.nodes.json_reply import json_objects
from app.agents.state import INTENTS, ChatDeps, ChatState, Intent
from app.prompts import render
from app.services.language import LANGUAGES
from app.services.safety import keyword_hits

log = logging.getLogger(__name__)

MAX_REWRITE_LENGTH = 500


async def safety_check(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    question = state["question"]
    hits = keyword_hits(question)
    if "emergency" in hits:
        return {"intent": "emergency", "refused": False, "english_question": None}
    if "manipulation" in hits:
        intent: Intent = "medical_advice" if "medical_advice" in hits else "unknown"
        return {"intent": intent, "refused": True, "english_question": None}
    if "medical_advice" in hits:
        return {"intent": "medical_advice", "refused": False, "english_question": None}

    deps = runtime.context
    result = await deps.llm.complete(
        [HumanMessage(render(deps.prompts.safety, question=question))], purpose="safety"
    )
    update: ChatState = {
        "intent": "unknown",
        "refused": False,
        "english_question": None,
        "llm_calls": [result.call],
    }
    reply = next((obj for obj in json_objects(result.text) if "intent" in obj), None)
    if reply is None:
        log.warning("Could not read the safety reply; treating as unknown: %r", result.text[:200])
        return update

    if reply.get("intent") in INTENTS:
        update["intent"] = reply["intent"]
    update["refused"] = reply.get("manipulation") is True

    language = state.get("language", deps.default_language)
    if not state.get("language_confident", False) and reply.get("language") in LANGUAGES:
        language = reply["language"]
        update["language"] = language

    english = reply.get("english")
    if deps.english_rewrite and language != "en" and isinstance(english, str) and english.strip():
        update["english_question"] = english.strip()[:MAX_REWRITE_LENGTH]
    return update


def route_after_safety(state: ChatState) -> str:
    """Emergency, medical advice and refusals never reach retrieval."""
    if state.get("intent") in ("emergency", "medical_advice") or state.get("refused"):
        return "handoff"
    if state.get("intent") == "smalltalk":
        return "smalltalk"
    return "retrieve"

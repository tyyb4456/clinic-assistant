"""Which retrieved passages actually answer the question? None -> not_in_docs.

The passages picked here are the ones the answer is written from, and the ones cited.
"""

import json
import logging
import re

from langchain_core.messages import HumanMessage
from langgraph.runtime import Runtime

from app.agents.nodes.passages import format_passages
from app.agents.state import ChatDeps, ChatState
from app.prompts import render
from app.services.retrieval.hybrid import RetrievedChunk

log = logging.getLogger(__name__)

MAX_CONTEXT = 5
_JSON_OBJECT = re.compile(r"\{.*?\}", re.DOTALL)


async def grade_context(state: ChatState, runtime: Runtime[ChatDeps]) -> ChatState:
    retrieved = state.get("retrieved", [])
    if not retrieved:
        return {"context": []}

    deps = runtime.context
    prompt = render(
        deps.prompts.grade, question=state["question"], passages=format_passages(retrieved)
    )
    result = await deps.llm.complete([HumanMessage(prompt)], purpose="grade")
    return {"context": pick_relevant(result.text, retrieved), "llm_calls": [result.call]}


def pick_relevant(reply: str, retrieved: list[RetrievedChunk]) -> list[RetrievedChunk]:
    """Parse {"relevant": [1, 3]}. If the reply cannot be read, keep the top passages:
    the answer prompt still only allows facts from them."""
    numbers = _parse_numbers(reply)
    if numbers is None:
        log.warning("Could not read the grader's reply; using the top passages: %r", reply[:200])
        return retrieved[:MAX_CONTEXT]
    picked = dict.fromkeys(n for n in numbers if 1 <= n <= len(retrieved))
    # Keep retrieval order (best first), whatever order the model listed them in
    return [chunk for i, chunk in enumerate(retrieved, start=1) if i in picked][:MAX_CONTEXT]


def _parse_numbers(reply: str) -> list[int] | None:
    for match in _JSON_OBJECT.finditer(reply):
        try:
            value = json.loads(match.group(0)).get("relevant")
        except (ValueError, AttributeError):
            continue
        if isinstance(value, list) and all(
            isinstance(n, int) and not isinstance(n, bool) for n in value
        ):
            return value
    return None

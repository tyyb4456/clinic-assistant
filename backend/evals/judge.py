"""LLM-as-judge, each score 0, 0.5 or 1:

- grade: how well does the answer match the expected answer?
- grade_context: did retrieval find the expected facts, and does the answer stick to what
  was found? Together with `grade` this says which step to fix: the search or the model.

Only questions that should be answered from the documents are judged; whether the
assistant answered, handed off or refused at all is checked by code (run_eval.py).

The judge is its own model (JUDGE_MODEL, JUDGE_BASE_URL, JUDGE_API_KEY in .env), so the
model being graded doesn't grade itself. Unset, the main LLM is used. The prompt is
app/prompts/judge.md and judge_context.md.
"""

import logging
from dataclasses import dataclass

from langchain_core.messages import HumanMessage

from app.agents.nodes.json_reply import json_objects
from app.core.config import get_settings
from app.prompts import get_prompts, render
from app.services.llm import LLMCall, LLMClient, get_llm, openai_compatible_client

log = logging.getLogger(__name__)

MAX_REASON_LENGTH = 300


@dataclass(frozen=True)
class Verdict:
    score: float | None  # None: the judge's reply could not be read
    reason: str
    call: LLMCall


@dataclass(frozen=True)
class ContextVerdict:
    found: float | None  # None: the judge's reply could not be read
    grounded: float | None
    reason: str


class Judge:
    def __init__(self, llm: LLMClient) -> None:
        self.llm = llm

    @property
    def model(self) -> str:
        return self.llm.model

    async def grade(self, *, question: str, language: str, expected: str, answer: str) -> Verdict:
        """Raises LLMError if every judge model fails (the runner retries)."""
        prompt = render(
            get_prompts().judge,
            question=question,
            language=language,
            expected=expected,
            answer=answer,
        )
        result = await self.llm.complete([HumanMessage(prompt)], purpose="judge")
        return parse_verdict(result.text, result.call)

    async def grade_context(
        self, *, question: str, expected: str, passages: str, answer: str
    ) -> ContextVerdict:
        """Raises LLMError if every judge model fails (the runner retries)."""
        prompt = render(
            get_prompts().judge_context,
            question=question,
            expected=expected,
            passages=passages,
            answer=answer,
        )
        result = await self.llm.complete([HumanMessage(prompt)], purpose="judge_context")
        return parse_context_verdict(result.text)


def parse_verdict(reply: str, call: LLMCall) -> Verdict:
    for obj in json_objects(reply):
        score = _score(obj.get("score"))
        if score is not None:
            return Verdict(score, _reason(obj), call)
    log.warning("Could not read the judge's reply: %r", reply[:200])
    return Verdict(None, "The judge's reply could not be read.", call)


def parse_context_verdict(reply: str) -> ContextVerdict:
    for obj in json_objects(reply):
        found, grounded = _score(obj.get("found")), _score(obj.get("grounded"))
        if found is not None and grounded is not None:
            return ContextVerdict(found, grounded, _reason(obj))
    log.warning("Could not read the judge's reply: %r", reply[:200])
    return ContextVerdict(None, None, "The judge's reply could not be read.")


def _score(value: object) -> float | None:
    if isinstance(value, int | float) and not isinstance(value, bool) and 0 <= value <= 1:
        return float(value)
    return None


def _reason(obj: dict) -> str:
    return str(obj.get("reason") or "").strip()[:MAX_REASON_LENGTH]


def get_judge() -> Judge:
    settings = get_settings()
    if not settings.judge_model:
        return Judge(get_llm())
    llm = openai_compatible_client(
        [settings.judge_model],
        api_key=settings.judge_api_key_resolved,
        base_url=settings.judge_base_url,
    )
    return Judge(llm)

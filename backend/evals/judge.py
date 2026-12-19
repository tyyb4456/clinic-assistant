"""LLM-as-judge: how well does an answer match the expected answer? 0, 0.5 or 1.

Only questions that should be answered from the documents are judged; whether the
assistant answered, handed off or refused at all is checked by code (run_eval.py).

The judge is its own model (JUDGE_MODEL, JUDGE_BASE_URL, JUDGE_API_KEY in .env), so the
model being graded doesn't grade itself. Unset, the main LLM is used. The prompt is
app/prompts/judge.md.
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


class Judge:
    def __init__(self, llm: LLMClient, prompt: str | None = None) -> None:
        self.llm = llm
        self._prompt = prompt if prompt is not None else get_prompts().judge

    @property
    def model(self) -> str:
        return self.llm.model

    async def grade(self, *, question: str, language: str, expected: str, answer: str) -> Verdict:
        """Raises LLMError if every judge model fails (the runner retries)."""
        prompt = render(
            self._prompt, question=question, language=language, expected=expected, answer=answer
        )
        result = await self.llm.complete([HumanMessage(prompt)], purpose="judge")
        return parse_verdict(result.text, result.call)


def parse_verdict(reply: str, call: LLMCall) -> Verdict:
    for obj in json_objects(reply):
        score = obj.get("score")
        if isinstance(score, int | float) and not isinstance(score, bool) and 0 <= score <= 1:
            reason = str(obj.get("reason") or "").strip()[:MAX_REASON_LENGTH]
            return Verdict(float(score), reason, call)
    log.warning("Could not read the judge's reply: %r", reply[:200])
    return Verdict(None, "The judge's reply could not be read.", call)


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

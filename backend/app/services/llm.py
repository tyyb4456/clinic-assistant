"""One wrapper for every chat-model call, so each call's cost is visible.

Any OpenAI-compatible API works (xkiro, OpenAI, ...): `LLM_BASE_URL`, `LLM_API_KEY` and the
model names come from .env. Every call is recorded as an `LLMCall` (model, tokens, cost,
latency), logged, and returned to the caller, which stores the totals on the message.

Fallback: if a model fails before it has produced any text, the next model in
`LLM_FALLBACK_MODELS` is tried. Once text has been streamed to the patient, a failure is
not retried with another model (the patient would see two half answers).
"""

import logging
import time
from collections.abc import AsyncIterator, Callable, Sequence
from dataclasses import dataclass
from decimal import Decimal
from functools import lru_cache
from typing import Any, Protocol

from langchain_core.messages import BaseMessage, BaseMessageChunk

from app.core.config import get_settings

log = logging.getLogger(__name__)

TokenCallback = Callable[[str], None]
Prices = dict[str, tuple[float, float]]  # model -> USD per million (input, output) tokens


class LLMError(RuntimeError):
    """Every model failed. The message is safe to show to a patient."""


class LLMNotConfigured(RuntimeError):
    pass


class ChatModel(Protocol):
    """What we need from a LangChain chat model (ChatOpenAI, or a fake in tests)."""

    def astream(self, input: Any, **kwargs: Any) -> AsyncIterator[BaseMessageChunk]: ...


@dataclass(frozen=True)
class LLMCall:
    purpose: str  # e.g. "grade", "answer"
    model: str
    input_tokens: int | None
    output_tokens: int | None
    cost_usd: Decimal | None  # None when the price is unknown
    latency_ms: int


@dataclass(frozen=True)
class LLMResult:
    text: str
    call: LLMCall


class LLMClient:
    def __init__(self, models: Sequence[tuple[str, ChatModel]], prices: Prices | None = None):
        if not models:
            raise ValueError("At least one model is needed")
        self._models = list(models)
        self._prices = prices or {}

    @property
    def model(self) -> str:
        return self._models[0][0]

    async def complete(
        self,
        messages: list[BaseMessage],
        *,
        purpose: str,
        on_token: TokenCallback | None = None,
    ) -> LLMResult:
        """Run the messages through the first model that works.

        `on_token` receives the answer as it streams. The result holds the full text and
        the call's record.
        """
        last_error: Exception | None = None
        for name, model in self._models:
            started = time.perf_counter()
            streamed = False
            full: BaseMessageChunk | None = None
            try:
                async for chunk in model.astream(messages):
                    full = chunk if full is None else full + chunk
                    piece = chunk.text
                    if piece and on_token is not None:
                        streamed = True
                        on_token(piece)
            except Exception as exc:
                log.warning(
                    "llm_call_failed purpose=%s model=%s latency_ms=%d error=%r",
                    purpose,
                    name,
                    _ms_since(started),
                    exc,
                )
                if streamed:
                    raise LLMError("The answer was interrupted. Please try again.") from exc
                last_error = exc
                continue

            call = self._record(purpose, name, full, _ms_since(started))
            return LLMResult(text=full.text if full is not None else "", call=call)

        raise LLMError("The assistant is not available right now. Please try again.") from (
            last_error
        )

    def _record(
        self, purpose: str, model: str, message: BaseMessageChunk | None, latency_ms: int
    ) -> LLMCall:
        usage = getattr(message, "usage_metadata", None) or {}
        input_tokens = usage.get("input_tokens")
        output_tokens = usage.get("output_tokens")
        call = LLMCall(
            purpose=purpose,
            model=model,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            cost_usd=self.cost(model, input_tokens, output_tokens),
            latency_ms=latency_ms,
        )
        log.info(
            "llm_call purpose=%s model=%s input_tokens=%s output_tokens=%s cost_usd=%s "
            "latency_ms=%d",
            call.purpose,
            call.model,
            call.input_tokens,
            call.output_tokens,
            call.cost_usd,
            call.latency_ms,
        )
        return call

    def cost(
        self, model: str, input_tokens: int | None, output_tokens: int | None
    ) -> Decimal | None:
        if input_tokens is None or output_tokens is None:
            return None
        if model in self._prices:
            per_input, per_output = self._prices[model]
            usd = (
                Decimal(str(per_input)) * input_tokens + Decimal(str(per_output)) * output_tokens
            ) / 1_000_000
            return usd.quantize(Decimal("0.000001"))
        if model.endswith(":free"):
            return Decimal("0")
        return None


def _ms_since(started: float) -> int:
    return round((time.perf_counter() - started) * 1000)


@lru_cache
def get_llm() -> LLMClient:
    """The app's LLM client. A FastAPI dependency, so tests can replace it."""
    settings = get_settings()
    if not settings.llm_api_key:
        raise LLMNotConfigured("LLM_API_KEY is not set")
    if not settings.llm_model_list:
        raise LLMNotConfigured("LLM_MODEL is not set")
    return openai_compatible_client(
        settings.llm_model_list, api_key=settings.llm_api_key, base_url=settings.llm_base_url
    )


def openai_compatible_client(
    model_names: Sequence[str], *, api_key: str, base_url: str = ""
) -> LLMClient:
    """An LLMClient over any OpenAI-compatible API, the first model tried first."""
    from langchain_openai import ChatOpenAI

    settings = get_settings()
    models = [
        (
            name,
            ChatOpenAI(
                model=name,
                api_key=api_key,
                base_url=base_url or None,
                temperature=0,
                stream_usage=True,  # token counts arrive with the last streamed chunk
                timeout=settings.llm_timeout_seconds,
                max_retries=settings.llm_max_retries,
            ),
        )
        for name in model_names
    ]
    return LLMClient(models, settings.llm_prices)

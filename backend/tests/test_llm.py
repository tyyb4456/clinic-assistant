"""The LLM wrapper: streaming, fallback, and a record (model, tokens, cost, latency) per call."""

from decimal import Decimal

import pytest
from langchain_core.messages import HumanMessage

from app.prompts import get_prompts, render
from app.services.llm import LLMClient, LLMError, LLMNotConfigured, get_llm
from tests.fakes import FakeChatModel

MESSAGES = [HumanMessage("What is the fee?")]


async def test_streams_text_and_records_the_call():
    model = FakeChatModel(lambda _: "The fee is Rs 2,000.")
    client = LLMClient([("paid-model", model)], prices={"paid-model": (1.0, 4.0)})
    pieces: list[str] = []

    result = await client.complete(MESSAGES, purpose="answer", on_token=pieces.append)

    assert result.text == "The fee is Rs 2,000."
    assert "".join(pieces) == result.text
    assert len(pieces) > 1
    call = result.call
    assert (call.purpose, call.model) == ("answer", "paid-model")
    assert (call.input_tokens, call.output_tokens) == (4, 5)
    assert call.cost_usd == Decimal("0.000024")  # (4 * 1 + 5 * 4) / 1M
    assert call.latency_ms >= 0


async def test_falls_back_when_a_model_fails_before_answering():
    broken = FakeChatModel(lambda _: "", fail=RuntimeError("401"))
    backup = FakeChatModel(lambda _: "ok")
    client = LLMClient([("main:free", broken), ("backup:free", backup)])

    result = await client.complete(MESSAGES, purpose="grade")

    assert result.text == "ok"
    assert result.call.model == "backup:free"
    assert len(broken.prompts) == len(backup.prompts) == 1


async def test_no_fallback_once_text_was_streamed():
    class DiesMidway(FakeChatModel):
        async def astream(self, messages, **kwargs):
            async for chunk in super().astream(messages, **kwargs):
                yield chunk
                raise RuntimeError("connection reset")

    backup = FakeChatModel(lambda _: "second answer")
    client = LLMClient([("main", DiesMidway(lambda _: "first answer")), ("backup", backup)])

    with pytest.raises(LLMError):
        await client.complete(MESSAGES, purpose="answer", on_token=lambda _: None)
    assert backup.prompts == []


async def test_error_when_every_model_fails():
    client = LLMClient([("a", FakeChatModel(lambda _: "", fail=TimeoutError()))])
    with pytest.raises(LLMError):
        await client.complete(MESSAGES, purpose="answer")


@pytest.mark.parametrize(
    ("model", "expected"),
    [("priced", Decimal("0.003000")), ("qwen/qwen3.7-max:free", Decimal("0")), ("other", None)],
)
def test_cost(model, expected):
    client = LLMClient([("x", FakeChatModel(str))], prices={"priced": (2.0, 10.0)})
    assert client.cost(model, 1000, 100) == expected


def test_cost_is_unknown_without_token_counts():
    client = LLMClient([("x", FakeChatModel(str))], prices={"x": (1.0, 1.0)})
    assert client.cost("x", None, None) is None


def test_not_configured_without_an_api_key():
    with pytest.raises(LLMNotConfigured):
        get_llm()


def test_prompt_files_load_and_render():
    prompts = get_prompts()
    assert "{{clinic_name}}" in prompts.system
    assert "Demo" in render(prompts.system, clinic_name="Demo")
    with pytest.raises(KeyError):
        render(prompts.answer, question="only one of two")

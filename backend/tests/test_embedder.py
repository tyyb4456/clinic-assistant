"""The Gemini embedder's batching, retries and checks, with a fake client (no network)."""

import httpx
import pytest

from app.db.models import EMBEDDING_DIM
from app.services.ingestion.embedder import EmbeddingError, GeminiEmbedder


class ApiError(Exception):
    """Shaped like google.genai's APIError: an HTTP status in `.code`."""

    def __init__(self, code: int) -> None:
        super().__init__(f"{code} error")
        self.code = code


def wrapped(cause: BaseException) -> Exception:
    """LangChain wraps Google's error; the status is only on the cause."""
    try:
        raise RuntimeError("Error embedding content") from cause
    except RuntimeError as exc:
        return exc


class FakeClient:
    def __init__(self, failures: list[BaseException] | None = None, dim: int = EMBEDDING_DIM):
        self.failures = list(failures or [])
        self.dim = dim
        self.calls: list[dict] = []

    def _maybe_fail(self) -> None:
        if self.failures:
            raise self.failures.pop(0)

    async def aembed_documents(self, texts, **kwargs):
        self.calls.append({"texts": texts, **kwargs})
        self._maybe_fail()
        return [[0.1] * self.dim for _ in texts]

    async def aembed_query(self, text, **kwargs):
        self.calls.append({"text": text, **kwargs})
        self._maybe_fail()
        return [0.2] * self.dim


def embedder(client: FakeClient, **kwargs) -> GeminiEmbedder:
    return GeminiEmbedder(client, "gemini-embedding-001", base_delay=0, **kwargs)


async def test_documents_are_sent_in_batches_with_the_document_task_type():
    client = FakeClient()
    vectors = await embedder(client, batch_size=50).embed_documents([f"t{i}" for i in range(120)])
    assert len(vectors) == 120
    assert [len(call["texts"]) for call in client.calls] == [50, 50, 20]
    assert {call["task_type"] for call in client.calls} == {"RETRIEVAL_DOCUMENT"}
    assert {call["output_dimensionality"] for call in client.calls} == {EMBEDDING_DIM}


async def test_query_uses_the_query_task_type():
    client = FakeClient()
    vector = await embedder(client).embed_query("doctor sahab kab aate hain?")
    assert len(vector) == EMBEDDING_DIM
    assert client.calls[0]["task_type"] == "RETRIEVAL_QUERY"


@pytest.mark.parametrize(
    "failure",
    [wrapped(ApiError(429)), wrapped(ApiError(503)), wrapped(httpx.ConnectError("reset"))],
)
async def test_rate_limits_and_outages_are_retried(failure):
    client = FakeClient(failures=[failure, failure])
    vectors = await embedder(client, max_retries=3).embed_documents(["fee list"])
    assert len(vectors) == 1
    assert len(client.calls) == 3


async def test_gives_up_after_max_retries_with_a_clear_message():
    client = FakeClient(failures=[wrapped(ApiError(429))] * 5)
    with pytest.raises(EmbeddingError, match="rate limit"):
        await embedder(client, max_retries=2).embed_documents(["fee list"])
    assert len(client.calls) == 3


@pytest.mark.parametrize(("code", "message"), [(400, "could not process"), (403, "API key")])
async def test_other_errors_are_not_retried(code, message):
    client = FakeClient(failures=[wrapped(ApiError(code))])
    with pytest.raises(EmbeddingError, match=message):
        await embedder(client).embed_documents(["fee list"])
    assert len(client.calls) == 1


async def test_wrong_dimension_is_rejected():
    with pytest.raises(EmbeddingError, match="dimensions"):
        await embedder(FakeClient(dim=768)).embed_documents(["fee list"])

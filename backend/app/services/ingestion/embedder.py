"""Embeddings: Google Gemini through langchain-google-genai.

Documents and questions are embedded with different task types (RETRIEVAL_DOCUMENT /
RETRIEVAL_QUERY), which Gemini uses to place questions near the passages that answer them.
Texts are sent in batches, and rate limits (429) and server errors are retried with
exponential backoff, since the free tier hits rate limits easily.
"""

import asyncio
import logging
import random
from functools import lru_cache
from typing import Protocol

import httpx

from app.core.config import get_settings
from app.db.models import EMBEDDING_DIM

log = logging.getLogger(__name__)

RETRYABLE_CODES = {429, 500, 502, 503, 504}


class EmbeddingError(RuntimeError):
    """Embedding failed. The message is safe to show to staff."""


class Embedder(Protocol):
    model: str

    async def embed_documents(self, texts: list[str]) -> list[list[float]]: ...

    async def embed_query(self, text: str) -> list[float]: ...


class LangchainEmbeddings(Protocol):
    async def aembed_documents(
        self, texts: list[str], *, task_type: str | None = None, **kwargs
    ) -> list[list[float]]: ...

    async def aembed_query(
        self, text: str, *, task_type: str | None = None, **kwargs
    ) -> list[float]: ...


def _status_code(exc: BaseException) -> int | None:
    """The HTTP status of a Google API error. LangChain wraps it, so look at the cause too."""
    for err in (exc, exc.__cause__):
        code = getattr(err, "code", None)
        if isinstance(code, int):
            return code
    return None


def _is_retryable(exc: BaseException) -> bool:
    if _status_code(exc) in RETRYABLE_CODES:
        return True
    # Network trouble (connection reset, timeout) has no status code
    return any(isinstance(err, httpx.TransportError | TimeoutError) for err in (exc, exc.__cause__))


class GeminiEmbedder:
    def __init__(
        self,
        client: LangchainEmbeddings,
        model: str,
        *,
        batch_size: int = 50,
        max_retries: int = 5,
        base_delay: float = 2.0,
    ) -> None:
        self._client = client
        self.model = model
        self._batch_size = batch_size
        self._max_retries = max_retries
        self._base_delay = base_delay

    async def embed_documents(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for start in range(0, len(texts), self._batch_size):
            batch = texts[start : start + self._batch_size]
            result = await self._with_retry(
                lambda batch=batch: self._client.aembed_documents(
                    batch,
                    task_type="RETRIEVAL_DOCUMENT",
                    output_dimensionality=EMBEDDING_DIM,
                    batch_size=len(batch),
                )
            )
            if len(result) != len(batch):
                raise EmbeddingError("The embedding service returned the wrong number of results")
            vectors.extend(result)
        return [_check_dimension(v) for v in vectors]

    async def embed_query(self, text: str) -> list[float]:
        vector = await self._with_retry(
            lambda: self._client.aembed_query(
                text, task_type="RETRIEVAL_QUERY", output_dimensionality=EMBEDDING_DIM
            )
        )
        return _check_dimension(vector)

    async def _with_retry(self, call):
        for attempt in range(self._max_retries + 1):
            try:
                return await call()
            except Exception as exc:
                code = _status_code(exc)
                if not _is_retryable(exc) or attempt == self._max_retries:
                    log.warning("Embedding request failed (status %s): %s", code, exc)
                    raise EmbeddingError(_staff_message(code)) from exc
                delay = self._base_delay * 2**attempt * (1 + random.random() / 2)
                log.info("Embedding request got %s; retry %d in %.1fs", code, attempt + 1, delay)
                await asyncio.sleep(delay)
        raise AssertionError("unreachable")


def _staff_message(code: int | None) -> str:
    if code == 429:
        return "The embedding service is busy (rate limit). Try again in a few minutes."
    if code in (401, 403):
        return "The embedding service rejected the API key. Check GOOGLE_API_KEY."
    if code in RETRYABLE_CODES:
        return "The embedding service is not responding. Try again later."
    return "The embedding service could not process this document."


def _check_dimension(vector: list[float]) -> list[float]:
    if len(vector) != EMBEDDING_DIM:
        raise EmbeddingError(
            f"Embedding has {len(vector)} dimensions; the database expects {EMBEDDING_DIM}"
        )
    return vector


class EmbeddingsNotConfigured(RuntimeError):
    pass


@lru_cache
def get_embedder() -> Embedder:
    """The app's embedder. A FastAPI dependency, so tests can replace it."""
    from langchain_google_genai import GoogleGenerativeAIEmbeddings

    settings = get_settings()
    if not settings.google_api_key:
        raise EmbeddingsNotConfigured("GOOGLE_API_KEY is not set")
    client = GoogleGenerativeAIEmbeddings(
        model=settings.embedding_model, google_api_key=settings.google_api_key
    )
    return GeminiEmbedder(
        client,
        settings.embedding_model,
        batch_size=settings.embedding_batch_size,
        max_retries=settings.embedding_max_retries,
    )

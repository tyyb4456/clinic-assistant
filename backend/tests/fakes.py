"""Stand-ins for the embedding and chat APIs. No test may call a real API."""

import hashlib
import json
import re
import uuid
from collections.abc import AsyncIterator, Callable

from langchain_core.messages import AIMessageChunk, BaseMessage

from app.db.models import EMBEDDING_DIM
from app.db.session import SessionLocal, set_tenant
from app.services.documents import save_upload
from app.services.ingestion.pipeline import ingest_document

_WORD = re.compile(r"[^\W_]+")


class BagOfWordsEmbedder:
    """Texts that share words get similar vectors, so vector search ranks sensibly."""

    model = "fake-bag-of-words"

    async def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [embed(t) for t in texts]

    async def embed_query(self, text: str) -> list[float]:
        return embed(text)


class SpyEmbedder(BagOfWordsEmbedder):
    """Remembers every search query it embedded."""

    def __init__(self) -> None:
        self.queries: list[str] = []

    async def embed_query(self, text: str) -> list[float]:
        self.queries.append(text)
        return embed(text)


def embed(text: str) -> list[float]:
    vector = [0.0] * EMBEDDING_DIM
    vector[0] = 0.01  # never all zeros (cosine distance would be undefined)
    for word in _WORD.findall(text.lower()):
        slot = int.from_bytes(hashlib.sha256(word.encode()).digest()[:4]) % (EMBEDDING_DIM - 1)
        vector[slot + 1] += 1.0
    return vector


class FakeChatModel:
    """Answers with `reply(prompt_text)`, streamed word by word, with token usage at the end."""

    def __init__(self, reply: Callable[[str], str], fail: Exception | None = None) -> None:
        self.reply = reply
        self.fail = fail
        self.prompts: list[str] = []

    async def astream(self, messages: list[BaseMessage], **_) -> AsyncIterator[AIMessageChunk]:
        prompt = "\n".join(m.text for m in messages)
        self.prompts.append(prompt)
        if self.fail is not None:
            raise self.fail
        words = re.findall(r"\S+\s*", self.reply(prompt))
        for word in words:
            yield AIMessageChunk(content=word)
        yield AIMessageChunk(
            content="",
            usage_metadata={
                "input_tokens": len(prompt.split()),
                "output_tokens": len(words),
                "total_tokens": len(prompt.split()) + len(words),
            },
        )


def grade_reply(prompt: str, keyword: str) -> str:
    """A grader that marks the passages containing `keyword` as relevant."""
    parts = re.split(r"^\[(\d+)\] ", prompt.split("Passages:", 1)[1], flags=re.M)[1:]
    numbered = zip(parts[::2], parts[1::2], strict=True)
    return json.dumps({"relevant": [int(n) for n, block in numbered if keyword in block]})


def parse_sse(body: str) -> list[tuple[str, dict]]:
    events = []
    for block in body.replace("\r\n", "\n").strip().split("\n\n"):
        fields = dict(line.split(": ", 1) for line in block.split("\n") if ": " in line)
        if "event" in fields:
            events.append((fields["event"], json.loads(fields["data"])))
    return events


async def ingest(clinic_id: uuid.UUID, files: dict[str, tuple[str, str, bytes]], replaces=None):
    """Upload and ingest files ({filename: (title, category, data)}) as the API would.

    Returns {filename: document_id}. `replaces` maps a filename to the document it replaces.
    """
    from app.db.models import Document

    embedder = BagOfWordsEmbedder()
    ids = {}
    for filename, (title, category, data) in files.items():
        async with SessionLocal() as session:
            await set_tenant(session, clinic_id)
            old = None
            if replaces and filename in replaces:
                old = await session.get_one(Document, replaces[filename])
            result = await save_upload(
                session,
                clinic_id,
                data=data,
                filename=filename,
                title=title,
                category=category,
                uploaded_by=None,
                replaces=old,
            )
            ids[filename] = result.document.id
        status = await ingest_document(clinic_id, ids[filename], embedder)
        assert status == "ready", f"{filename} ended as {status}"
    return ids


def safety_reply(
    intent: str = "info",
    *,
    language: str = "en",
    english: str | None = None,
    manipulation: bool = False,
) -> str:
    """What the safety_check call answers (prompts/safety.md)."""
    return json.dumps(
        {"intent": intent, "manipulation": manipulation, "language": language, "english": english},
        ensure_ascii=False,
    )


def is_safety_prompt(prompt: str) -> bool:
    return '"manipulation"' in prompt


def is_grade_prompt(prompt: str) -> bool:
    return '"relevant"' in prompt


class ScriptedModel(FakeChatModel):
    """The whole turn: classifies with `safety`, grades by keyword, then answers `answer`."""

    def __init__(
        self, keyword: str, answer: str = "", *, safety: str | None = None, **kwargs
    ) -> None:
        self.safety = safety if safety is not None else safety_reply()
        self.keyword = keyword
        self.answer = answer
        super().__init__(self._reply, **kwargs)

    def _reply(self, prompt: str) -> str:
        if is_safety_prompt(prompt):
            return self.safety
        if is_grade_prompt(prompt):
            return grade_reply(prompt, self.keyword)
        return self.answer

    def prompts_for(self, kind: str) -> list[str]:
        test = {"safety": is_safety_prompt, "grade": is_grade_prompt}.get(kind)
        if test is not None:
            return [p for p in self.prompts if test(p)]
        return [p for p in self.prompts if not is_safety_prompt(p) and not is_grade_prompt(p)]

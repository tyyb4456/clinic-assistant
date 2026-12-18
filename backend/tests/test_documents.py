"""Document API: upload, dedupe, replace, retry, delete, and clinic isolation.

The embedder is a fake (no network). Background ingestion runs inside the test request,
because the ASGI test transport waits for background tasks to finish.
"""

import hashlib
from pathlib import Path

import pytest
from sqlalchemy import text

from app.api.documents import require_embedder
from app.core.config import get_settings
from app.db.models import EMBEDDING_DIM
from app.main import app
from app.services.ingestion.embedder import EmbeddingError, get_embedder
from tests.clerk_tokens import make_token

SAMPLES = Path(__file__).resolve().parents[1] / "data" / "sample_clinic"
URL = "/admin/documents"


class FakeEmbedder:
    model = "fake"

    def __init__(self) -> None:
        self.fail = False
        self.texts: list[str] = []

    async def embed_documents(self, texts):
        if self.fail:
            raise EmbeddingError("The embedding service is busy (rate limit).")
        self.texts.extend(texts)
        return [_vector(t) for t in texts]

    async def embed_query(self, text):
        return _vector(text)


def _vector(text: str) -> list[float]:
    seed = hashlib.sha256(text.encode()).digest()
    return [(seed[i % 32] + 1) / 256 for i in range(EMBEDDING_DIM)]


@pytest.fixture
def embedder(client):
    fake = FakeEmbedder()
    app.dependency_overrides[require_embedder] = lambda: fake
    return fake


@pytest.fixture
def headers(signing_key):
    def for_clinic(clinic, role: str = "admin") -> dict:
        token = make_token(signing_key, org_id=clinic.clerk_org_id, role=role)
        return {"Authorization": f"Bearer {token}"}

    return for_clinic


def sample(name: str) -> tuple[str, bytes]:
    return name, (SAMPLES / name).read_bytes()


def txt(name: str, body: str) -> tuple[str, bytes]:
    return name, body.encode()


async def upload(client, headers, file, url=URL, **form):
    return await client.post(url, headers=headers, files={"file": file}, data=form)


async def db_rows(owner_engine, sql: str, **params) -> list:
    async with owner_engine.connect() as conn:
        return (await conn.execute(text(sql), params)).all()


# ── Upload and ingestion ──
async def test_upload_is_chunked_embedded_and_ready(
    client, clinics, headers, embedder, owner_engine
):
    a, _ = clinics
    response = await upload(client, headers(a), sample("fees.pdf"), category="fees")
    assert response.status_code == 202
    assert response.json()["duplicate"] is False

    doc_id = response.json()["document"]["id"]
    doc = (await client.get(f"{URL}/{doc_id}", headers=headers(a))).json()
    assert doc["status"] == "ready", doc["error_message"]
    assert doc["title"] == "Fees"
    assert doc["category"] == "fees"
    assert doc["page_count"] == 2
    assert doc["mime_type"] == "application/pdf"
    assert doc["chunk_count"] > 0

    chunks = await db_rows(
        owner_engine,
        "SELECT clinic_id, page_number, vector_dims(embedding::vector), is_active, content "
        "FROM chunks WHERE document_id = :d ORDER BY chunk_index",
        d=doc_id,
    )
    assert len(chunks) == doc["chunk_count"]
    assert {(c[0], c[2], c[3]) for c in chunks} == {(a.id, EMBEDDING_DIM, True)}
    assert {c[1] for c in chunks} == {1, 2}
    assert embedder.texts[0].startswith("Fees\n"), "the document title is embedded with the chunk"


async def test_file_is_stored_under_the_clinic_folder(
    client, clinics, headers, embedder, owner_engine
):
    a, _ = clinics
    response = await upload(client, headers(a), txt("../../evil name.txt", "Parking is free."))
    doc_id = response.json()["document"]["id"]
    ((storage_path,),) = await db_rows(
        owner_engine, "SELECT storage_path FROM documents WHERE id = :d", d=doc_id
    )
    path = Path(storage_path)
    assert path.parent == Path(get_settings().upload_dir) / str(a.id)
    assert path.read_bytes() == b"Parking is free."
    assert "evil" not in path.name


async def test_same_file_twice_is_not_stored_again(
    client, clinics, headers, embedder, owner_engine
):
    a, _ = clinics
    count_chunks = "SELECT count(*) FROM chunks WHERE clinic_id = :c"
    first = await upload(client, headers(a), sample("doctor_timings.pdf"))
    ((after_first,),) = await db_rows(owner_engine, count_chunks, c=a.id)
    embedded = len(embedder.texts)

    second = await upload(client, headers(a), sample("doctor_timings.pdf"), title="Again")

    assert second.status_code == 200
    assert second.json()["duplicate"] is True
    assert second.json()["document"]["id"] == first.json()["document"]["id"]
    ((after_second,),) = await db_rows(owner_engine, count_chunks, c=a.id)
    assert after_second == after_first
    assert len(embedder.texts) == embedded, "a duplicate is not embedded again"
    docs = (await client.get(URL, headers=headers(a))).json()
    assert sum(d["original_filename"] == "doctor_timings.pdf" for d in docs) == 1


async def test_same_file_in_another_clinic_is_its_own_document(client, clinics, headers, embedder):
    a, b = clinics
    first = await upload(client, headers(a), sample("faq_ur.txt"))
    second = await upload(client, headers(b), sample("faq_ur.txt"))
    assert second.status_code == 202
    assert second.json()["document"]["id"] != first.json()["document"]["id"]


async def test_failed_ingestion_is_recorded_and_can_be_retried(client, clinics, headers, embedder):
    a, _ = clinics
    embedder.fail = True
    response = await upload(client, headers(a), txt("hours.txt", "Open 9 to 5."))
    doc_id = response.json()["document"]["id"]
    doc = (await client.get(f"{URL}/{doc_id}", headers=headers(a))).json()
    assert doc["status"] == "failed"
    assert "rate limit" in doc["error_message"]
    assert doc["chunk_count"] == 0

    embedder.fail = False
    retried = await client.post(f"{URL}/{doc_id}/retry", headers=headers(a))
    assert retried.status_code == 202
    doc = (await client.get(f"{URL}/{doc_id}", headers=headers(a))).json()
    assert doc["status"] == "ready"
    assert doc["error_message"] is None

    again = await client.post(f"{URL}/{doc_id}/retry", headers=headers(a))
    assert again.status_code == 409


# ── Replace ──
async def test_replace_leaves_only_the_new_versions_chunks_active(
    client, clinics, headers, embedder, owner_engine
):
    a, _ = clinics
    old = await upload(
        client, headers(a), txt("fees.txt", "Consultation fee: Rs 2,000"), category="fees"
    )
    old_id = old.json()["document"]["id"]

    new = await upload(
        client,
        headers(a),
        txt("fees-2027.txt", "Consultation fee: Rs 2,500"),
        url=f"{URL}/{old_id}/replace",
    )
    assert new.status_code == 202
    new_doc = new.json()["document"]
    assert new_doc["replaces_document_id"] == old_id
    assert new_doc["version"] == 2
    assert new_doc["category"] == "fees", "category defaults to the old version's"
    assert new_doc["title"] == "Fees", "title defaults to the old version's"

    old_doc = (await client.get(f"{URL}/{old_id}", headers=headers(a))).json()
    assert old_doc["is_active"] is False
    active = await db_rows(
        owner_engine,
        "SELECT content FROM chunks WHERE clinic_id = :c AND is_active AND content LIKE '%fee:%'",
        c=a.id,
    )
    assert [row[0] for row in active] == ["Consultation fee: Rs 2,500"]

    listed = (await client.get(URL, headers=headers(a))).json()
    assert old_id not in [d["id"] for d in listed]
    history = (await client.get(URL, headers=headers(a), params={"include_inactive": True})).json()
    assert old_id in [d["id"] for d in history]


async def test_old_version_stays_active_until_the_new_one_is_ready(
    client, clinics, headers, embedder
):
    a, _ = clinics
    old = await upload(client, headers(a), txt("t.txt", "Dr. Ahmed: 9 AM to 1 PM"))
    old_id = old.json()["document"]["id"]

    embedder.fail = True
    new = await upload(
        client, headers(a), txt("t2.txt", "Dr. Ahmed: 10 AM"), url=f"{URL}/{old_id}/replace"
    )
    new_id = new.json()["document"]["id"]
    assert (await client.get(f"{URL}/{new_id}", headers=headers(a))).json()["status"] == "failed"
    assert (await client.get(f"{URL}/{old_id}", headers=headers(a))).json()["is_active"] is True

    embedder.fail = False
    await client.post(f"{URL}/{new_id}/retry", headers=headers(a))
    assert (await client.get(f"{URL}/{old_id}", headers=headers(a))).json()["is_active"] is False


async def test_cannot_replace_a_replaced_document(client, clinics, headers, embedder):
    a, _ = clinics
    old = await upload(client, headers(a), txt("a.txt", "Version one"))
    old_id = old.json()["document"]["id"]
    await upload(client, headers(a), txt("b.txt", "Version two"), url=f"{URL}/{old_id}/replace")
    again = await upload(
        client, headers(a), txt("c.txt", "Version three"), url=f"{URL}/{old_id}/replace"
    )
    assert again.status_code == 409


# ── Delete ──
async def test_delete_takes_the_document_out_of_search(
    client, clinics, headers, embedder, owner_engine
):
    a, _ = clinics
    response = await upload(client, headers(a), txt("lab.txt", "Lab opens at 8 AM."))
    doc_id = response.json()["document"]["id"]

    assert (await client.delete(f"{URL}/{doc_id}", headers=headers(a))).status_code == 204
    assert (await client.delete(f"{URL}/{doc_id}", headers=headers(a))).status_code == 204
    rows = await db_rows(
        owner_engine, "SELECT is_active FROM chunks WHERE document_id = :d", d=doc_id
    )
    assert rows and not any(row[0] for row in rows)
    assert doc_id not in [d["id"] for d in (await client.get(URL, headers=headers(a))).json()]

    again = await upload(client, headers(a), txt("lab.txt", "Lab opens at 8 AM."))
    assert again.status_code == 202, "a deleted file can be uploaded again"


# ── Isolation ──
@pytest.mark.parametrize(
    ("method", "suffix"),
    [("get", ""), ("delete", ""), ("post", "/retry")],
)
async def test_another_clinics_document_is_not_found(
    client, clinics, headers, embedder, method, suffix
):
    a, b = clinics
    response = await getattr(client, method)(f"{URL}/{a.document_id}{suffix}", headers=headers(b))
    assert response.status_code == 404


async def test_cannot_replace_another_clinics_document(client, clinics, headers, embedder):
    a, b = clinics
    response = await upload(
        client, headers(b), txt("x.txt", "Hijack"), url=f"{URL}/{a.document_id}/replace"
    )
    assert response.status_code == 404


async def test_list_shows_only_own_clinics_documents(client, clinics, headers, embedder):
    a, b = clinics
    ids = {
        d["id"]
        for d in (
            await client.get(URL, headers=headers(b), params={"include_inactive": True})
        ).json()
    }
    assert str(b.document_id) in ids
    assert str(a.document_id) not in ids


async def test_staff_members_can_upload(client, clinics, headers, embedder):
    a, _ = clinics
    response = await upload(client, headers(a, role="member"), txt("s.txt", "Staff upload"))
    assert response.status_code == 202


# ── Rejected uploads ──
async def test_upload_needs_sign_in(client, clinics, embedder):
    response = await client.post(URL, files={"file": txt("a.txt", "x")})
    assert response.status_code == 401


@pytest.mark.parametrize(
    ("file", "status"),
    [
        (("scan.png", b"\x89PNG\r\n"), 415),
        (("virus.exe", b"MZ"), 415),
        (("fake.pdf", b"MZ\x90\x00 not a pdf"), 422),
        (("empty.txt", b""), 422),
        (("latin1.txt", "café".encode("latin-1")), 422),
    ],
)
async def test_bad_files_are_rejected(client, clinics, headers, embedder, file, status):
    a, _ = clinics
    response = await upload(client, headers(a), file)
    assert response.status_code == status, response.text


async def test_unknown_category_is_rejected(client, clinics, headers, embedder):
    a, _ = clinics
    response = await upload(client, headers(a), txt("a.txt", "x"), category="secrets")
    assert response.status_code == 422


async def test_too_large_file_is_rejected(client, clinics, headers, embedder, monkeypatch):
    a, _ = clinics
    monkeypatch.setattr(get_settings(), "max_upload_mb", 0)
    response = await upload(client, headers(a), txt("a.txt", "x"))
    assert response.status_code == 413


async def test_upload_without_embedding_key_is_unavailable(client, clinics, headers):
    a, _ = clinics
    get_embedder.cache_clear()  # GOOGLE_API_KEY is blank in tests
    response = await upload(client, headers(a), txt("a.txt", "x"))
    assert response.status_code == 503

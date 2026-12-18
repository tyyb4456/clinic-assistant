"""Background ingestion. FastAPI's BackgroundTasks runs this after the upload response
is sent. Moving to a real queue later only means calling `run_ingestion` from a worker."""

import logging
import uuid

from app.services.ingestion.embedder import Embedder
from app.services.ingestion.pipeline import ingest_document

log = logging.getLogger(__name__)


async def run_ingestion(clinic_id: uuid.UUID, document_id: uuid.UUID, embedder: Embedder) -> None:
    try:
        await ingest_document(clinic_id, document_id, embedder)
    except Exception:
        # ingest_document records failures on the document; this only catches failures
        # to record them (e.g. the database went away), which must not vanish silently.
        log.exception("Background ingestion of document %s crashed", document_id)

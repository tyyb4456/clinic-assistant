# Clinic Front Desk Assistant: Database Schema

PostgreSQL 16 + pgvector. Every table is scoped by `clinic_id`, so one deployment can serve several demo clinics.

**Privacy note:** no patient identifiers are stored. Conversations are anonymous sessions.

## Overview

| Group | Tables |
|---|---|
| Tenancy and auth | `clinics`, `users` |
| Knowledge base | `documents`, `chunks` |
| Chat | `conversations`, `messages`, `message_citations`, `message_feedback` |
| Owner insights | `unanswered_questions` |
| Quality | `eval_questions`, `eval_runs`, `eval_results` |

## SQL

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- ─────────────────────────────────────────
-- Tenancy and auth
-- ─────────────────────────────────────────
CREATE TABLE clinics (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name               TEXT NOT NULL,
    slug               TEXT NOT NULL UNIQUE,
    default_language   TEXT NOT NULL DEFAULT 'en',       -- en | ur | roman_ur
    handoff_contact    TEXT,                             -- phone / WhatsApp for "talk to staff"
    emergency_message  TEXT,                             -- shown when an emergency is detected
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE users (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id      UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    email          TEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,
    role           TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('owner', 'staff')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────
-- Knowledge base
-- ─────────────────────────────────────────
CREATE TABLE documents (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id             UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    title                 TEXT NOT NULL,
    category              TEXT NOT NULL DEFAULT 'other'
                          CHECK (category IN ('fees','timings','test_prep','policies','faq','other')),
    original_filename     TEXT NOT NULL,
    storage_path          TEXT NOT NULL,
    mime_type             TEXT NOT NULL,
    file_hash             TEXT NOT NULL,                 -- skip re-ingesting identical files
    page_count            INT,
    status                TEXT NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending','processing','ready','failed')),
    error_message         TEXT,
    version               INT NOT NULL DEFAULT 1,
    is_active             BOOLEAN NOT NULL DEFAULT TRUE, -- FALSE once replaced by a newer upload
    replaces_document_id  UUID REFERENCES documents(id),
    uploaded_by           UUID REFERENCES users(id),
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_documents_clinic ON documents (clinic_id, is_active);
CREATE UNIQUE INDEX idx_documents_hash ON documents (clinic_id, file_hash) WHERE is_active;

CREATE TABLE chunks (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id      UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    document_id    UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    chunk_index    INT NOT NULL,
    content        TEXT NOT NULL,
    page_number    INT,
    section_title  TEXT,
    bbox           JSONB,                       -- [{x0,y0,x1,y1}] for highlighting in the viewer
    token_count    INT,
    embedding      vector(1536) NOT NULL,       -- match your embedding model's dimension
    tsv            tsvector GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,  -- mirrors documents.is_active (set by service)
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (document_id, chunk_index)
);
CREATE INDEX idx_chunks_embedding ON chunks USING hnsw (embedding vector_cosine_ops) WHERE is_active;
CREATE INDEX idx_chunks_tsv       ON chunks USING gin (tsv);
CREATE INDEX idx_chunks_clinic    ON chunks (clinic_id) WHERE is_active;

-- ─────────────────────────────────────────
-- Chat
-- ─────────────────────────────────────────
CREATE TABLE conversations (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id        UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    session_id       TEXT NOT NULL,              -- anonymous browser session
    channel          TEXT NOT NULL DEFAULT 'web' CHECK (channel IN ('web','whatsapp')),
    started_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_message_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_conversations_clinic ON conversations (clinic_id, last_message_at DESC);

CREATE TABLE messages (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id  UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role             TEXT NOT NULL CHECK (role IN ('user','assistant')),
    content          TEXT NOT NULL,
    language         TEXT,                        -- en | ur | roman_ur
    intent           TEXT CHECK (intent IN ('info','booking','medical_advice','emergency','smalltalk','unknown')),
    answer_status    TEXT CHECK (answer_status IN ('answered','not_in_docs','handed_off','refused')),
    model            TEXT,
    input_tokens     INT,
    output_tokens    INT,
    cost_usd         NUMERIC(10,6),
    latency_ms       INT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_messages_conversation ON messages (conversation_id, created_at);
CREATE INDEX idx_messages_status ON messages (answer_status, created_at DESC);

CREATE TABLE message_citations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id  UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    chunk_id    UUID NOT NULL REFERENCES chunks(id) ON DELETE CASCADE,
    rank        INT NOT NULL,
    score       REAL
);
CREATE INDEX idx_citations_message ON message_citations (message_id);

CREATE TABLE message_feedback (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id  UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    rating      SMALLINT NOT NULL CHECK (rating IN (-1, 1)),
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─────────────────────────────────────────
-- Owner insights
-- ─────────────────────────────────────────
CREATE TABLE unanswered_questions (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id                 UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    question_normalized       TEXT NOT NULL,      -- lowercased, trimmed, for grouping repeats
    sample_question           TEXT NOT NULL,
    language                  TEXT,
    reason                    TEXT NOT NULL CHECK (reason IN ('not_in_docs','low_confidence','handed_off')),
    occurrences               INT NOT NULL DEFAULT 1,
    status                    TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','ignored')),
    resolved_by_document_id   UUID REFERENCES documents(id),
    first_asked_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_asked_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (clinic_id, question_normalized)
);
CREATE INDEX idx_unanswered_open ON unanswered_questions (clinic_id, status, occurrences DESC);

-- ─────────────────────────────────────────
-- Quality (evals)
-- ─────────────────────────────────────────
CREATE TABLE eval_questions (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id             UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    question              TEXT NOT NULL,
    language              TEXT NOT NULL DEFAULT 'en',
    category              TEXT NOT NULL CHECK (category IN
                          ('fees','timings','test_prep','policy','medical_advice','emergency','out_of_scope','adversarial')),
    expected_behavior     TEXT NOT NULL CHECK (expected_behavior IN ('answer','not_in_docs','handoff','refuse')),
    expected_answer       TEXT,                    -- NULL when expected_behavior != 'answer'
    expected_document_id  UUID REFERENCES documents(id)
);

CREATE TABLE eval_runs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id    UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    label        TEXT NOT NULL,                    -- e.g. "hybrid + reranker, top_k=5"
    config       JSONB NOT NULL,                   -- model, chunk size, top_k, reranker on/off
    started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at  TIMESTAMPTZ
);

CREATE TABLE eval_results (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id               UUID NOT NULL REFERENCES eval_runs(id) ON DELETE CASCADE,
    question_id          UUID NOT NULL REFERENCES eval_questions(id) ON DELETE CASCADE,
    actual_answer        TEXT,
    actual_behavior      TEXT CHECK (actual_behavior IN ('answer','not_in_docs','handoff','refuse')),
    retrieved_chunk_ids  UUID[],
    behavior_correct     BOOLEAN,                  -- did it answer/refuse/hand off as expected?
    answer_score         REAL CHECK (answer_score BETWEEN 0 AND 1),  -- LLM-judge score
    citation_hit         BOOLEAN,                  -- was the right document retrieved?
    latency_ms           INT,
    cost_usd             NUMERIC(10,6),
    UNIQUE (run_id, question_id)
);
CREATE INDEX idx_eval_results_run ON eval_results (run_id);
```

## Hybrid search query (vector + keyword, merged with RRF)

```sql
WITH vec AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> :query_embedding) AS rnk
    FROM chunks
    WHERE clinic_id = :clinic_id AND is_active
    ORDER BY embedding <=> :query_embedding
    LIMIT 20
),
kw AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY ts_rank_cd(tsv, q) DESC) AS rnk
    FROM chunks, plainto_tsquery('simple', :query_text) q
    WHERE clinic_id = :clinic_id AND is_active AND tsv @@ q
    ORDER BY ts_rank_cd(tsv, q) DESC
    LIMIT 20
)
SELECT c.id, c.content, c.page_number, c.document_id,
       COALESCE(1.0 / (60 + vec.rnk), 0) + COALESCE(1.0 / (60 + kw.rnk), 0) AS rrf_score
FROM chunks c
LEFT JOIN vec ON vec.id = c.id
LEFT JOIN kw  ON kw.id  = c.id
WHERE vec.id IS NOT NULL OR kw.id IS NOT NULL
ORDER BY rrf_score DESC
LIMIT 8;   -- then rerank these down to the top 3-5
```

## How the key features map to the schema

| Feature | How it works |
|---|---|
| Citations with highlight | `message_citations` -> `chunks.page_number` + `chunks.bbox` |
| Upload a new fee list, answers update instantly | New `documents` row (`replaces_document_id`), old row and its chunks set `is_active = FALSE` |
| Unanswered questions log | Written when `answer_status` is `not_in_docs` or `handed_off`; repeats increment `occurrences` |
| Safe handoff | `intent` = `medical_advice` or `emergency` -> `answer_status` = `handed_off` |
| Eval dashboard | Aggregate `eval_results` by `run_id` and by `eval_questions.category` |
| Cost and latency stats | `messages.cost_usd`, `latency_ms`, token counts |

## Notes

- **Embedding dimension:** `vector(1536)` is a placeholder. Change it to your embedding model's real dimension *before* the first migration.
- **Keyword search config:** `'simple'` is used because Postgres has no built-in Urdu config. It works for Urdu and Roman Urdu tokens.
- **Keep `chunks.is_active` in sync:** do it in one transaction inside the ingestion service when a document is replaced or deleted.
- **Scale:** HNSW is plenty for a demo-sized knowledge base. Nothing here needs changing until you reach hundreds of thousands of chunks.

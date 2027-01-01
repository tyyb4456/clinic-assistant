# Clinic Front Desk Assistant: Database Schema

PostgreSQL 17 + pgvector (`pgvector/pgvector:pg17`). Every table is scoped by `clinic_id`, except `pilot_requests`, so one deployment can serve several clinics, and the database itself enforces that one clinic cannot see another's data.

**Privacy note:** no patient identifiers are stored. Patients never log in; conversations are anonymous sessions.

**Auth:** staff sign in with **Clerk**. Each clinic is one Clerk Organization. We store no passwords.

## Overview

| Group | Tables |
|---|---|
| Tenancy and auth | `clinics`, `users` (mirror of Clerk organization members) |
| Knowledge base | `documents`, `chunks` |
| Chat | `conversations`, `messages`, `message_citations`, `message_feedback` |
| Owner insights | `unanswered_questions` |
| Landing page | `pilot_requests` (not tenant data) |
| Quality | `eval_questions`, `eval_runs`, `eval_results` |

## Tenant isolation and auth

Isolation has three layers. Each one alone would catch most bugs; together they make a cross-clinic leak require three separate mistakes.

| Layer | What it does |
|---|---|
| 1. App | The clinic comes from the Clerk token (staff) or the chat URL slug (patients), never from the request body. Every query filters by `clinic_id`. |
| 2. Row-level security | The API connects as `clinic_app`, which is subject to RLS. Every tenant table has a policy `clinic_id = current_clinic_id()`. With no clinic set, every table looks empty. |
| 3. Composite foreign keys | A row can only point to rows of the **same** clinic, e.g. `(clinic_id, chunk_id) → chunks (clinic_id, id)`. A cross-clinic link cannot be stored. |

### Database roles

| Role | Used by | Row-level security |
|---|---|---|
| `clinic` | Alembic migrations, `scripts/` (create clinic, seed, reset) | Bypassed (superuser in local Docker) |
| `clinic_app` | The API (`DATABASE_URL`) | **Enforced**: not a superuser, not the table owner, no `BYPASSRLS` |

### How a request sets its clinic

At the start of each transaction, after the clinic is known:

```sql
SELECT set_config('app.clinic_id', :clinic_id, true);   -- true = only for this transaction (like SET LOCAL)
```

`set_config` is used instead of `SET LOCAL` because it accepts a bind parameter. The setting ends with the transaction, so a pooled connection never carries one clinic's ID into the next request.

### Finding the clinic before it is set

RLS hides `clinics` until a clinic is set, so two `SECURITY DEFINER` functions are the only way in. They return an ID and nothing else.

| Caller | Input | Function |
|---|---|---|
| Patient chat | `/c/{slug}` | `clinic_id_for_slug(slug)` |
| Staff (admin API) | Active organization in the Clerk token | `clinic_id_for_clerk_org(org_id)` |

### Clerk mapping

| Clerk | Ours |
|---|---|
| Organization | `clinics` row, linked by `clinics.clerk_org_id` |
| Organization member | `users` row, linked by `users.clerk_user_id`, added on the member's first request |
| Role `org:admin` | `owner` |
| Role `org:member` | `staff` |

The role in the token is the source of truth for permissions. `users.role` is a copy for display and for `uploaded_by`.

### Patient sessions

`POST /c/{slug}/sessions` returns a long random token. The browser keeps it; the database keeps only its SHA-256 hash in `conversations.session_id`. Conversations are always looked up by `(clinic_id, session_id)`.

## SQL

```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- The clinic set for the current transaction, or NULL if none
CREATE FUNCTION current_clinic_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('app.clinic_id', true), '')::uuid
$$;

-- ─────────────────────────────────────────
-- Tenancy and auth
-- ─────────────────────────────────────────
CREATE TABLE clinics (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name               TEXT NOT NULL,
    slug               TEXT NOT NULL UNIQUE,             -- used in the patient chat URL /c/{slug}
    clerk_org_id       TEXT UNIQUE,                      -- NULL until linked; staff cannot sign in before that
    default_language   TEXT NOT NULL DEFAULT 'en',       -- en | ur | roman_ur
    handoff_contact    TEXT,                             -- phone / WhatsApp for "talk to staff"
    emergency_message  TEXT,                             -- shown when an emergency is detected
    notification_email TEXT,                             -- emailed on a handoff; NULL = no alerts (0006)
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- "Book a free pilot" requests (0006). No clinic_id: these clinics are not customers yet.
-- clinic_app may only INSERT; scripts/list_pilot_requests.py reads them as the owner role.
CREATE TABLE pilot_requests (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_name   TEXT NOT NULL,
    contact_name  TEXT NOT NULL,
    contact       TEXT NOT NULL,                         -- email or WhatsApp number
    doctors       TEXT NOT NULL CHECK (doctors IN ('1','2-5','6+')),
    message       TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Mirror of Clerk organization members. No passwords: Clerk handles sign-in.
CREATE TABLE users (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id      UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    clerk_user_id  TEXT NOT NULL,
    email          TEXT,
    role           TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('owner', 'staff')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (clinic_id, clerk_user_id),     -- one Clerk user can belong to several clinics
    UNIQUE (clinic_id, id)                 -- target for composite foreign keys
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
    storage_path          TEXT NOT NULL,                 -- uploads/{clinic_id}/{generated name}
    mime_type             TEXT NOT NULL,
    file_hash             TEXT NOT NULL,                 -- skip re-ingesting identical files
    page_count            INT,
    status                TEXT NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending','processing','ready','failed')),
    error_message         TEXT,
    version               INT NOT NULL DEFAULT 1,
    is_active             BOOLEAN NOT NULL DEFAULT TRUE, -- FALSE once replaced by a newer upload
    replaces_document_id  UUID,
    uploaded_by           UUID,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (clinic_id, id),
    FOREIGN KEY (clinic_id, replaces_document_id) REFERENCES documents (clinic_id, id),
    FOREIGN KEY (clinic_id, uploaded_by)          REFERENCES users (clinic_id, id)
);
CREATE INDEX idx_documents_clinic ON documents (clinic_id, is_active);
CREATE UNIQUE INDEX idx_documents_hash ON documents (clinic_id, file_hash) WHERE is_active;

CREATE TABLE chunks (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id      UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    document_id    UUID NOT NULL,
    chunk_index    INT NOT NULL,
    content        TEXT NOT NULL,
    page_number    INT,
    section_title  TEXT,
    bbox           JSONB,                       -- [{x0,y0,x1,y1}] for highlighting in the viewer
    token_count    INT,
    embedding      halfvec(3072) NOT NULL,      -- gemini-embedding-001; halfvec because HNSW indexes vector only up to 2000 dims
    tsv            tsvector GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,  -- mirrors documents.is_active (set by service)
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (document_id, chunk_index),
    UNIQUE (clinic_id, id),
    FOREIGN KEY (clinic_id, document_id) REFERENCES documents (clinic_id, id) ON DELETE CASCADE
);
CREATE INDEX idx_chunks_embedding ON chunks USING hnsw (embedding halfvec_cosine_ops) WHERE is_active;
CREATE INDEX idx_chunks_tsv       ON chunks USING gin (tsv);
CREATE INDEX idx_chunks_clinic    ON chunks (clinic_id) WHERE is_active;

-- ─────────────────────────────────────────
-- Chat
-- ─────────────────────────────────────────
CREATE TABLE conversations (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id        UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    session_id       TEXT NOT NULL,              -- SHA-256 of the patient's session token, never the token
    channel          TEXT NOT NULL DEFAULT 'web' CHECK (channel IN ('web','whatsapp')),
    started_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_message_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (clinic_id, id)
);
CREATE INDEX idx_conversations_clinic  ON conversations (clinic_id, last_message_at DESC);
CREATE INDEX idx_conversations_session ON conversations (clinic_id, session_id);

CREATE TABLE messages (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id        UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    conversation_id  UUID NOT NULL,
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
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (clinic_id, id),
    FOREIGN KEY (clinic_id, conversation_id) REFERENCES conversations (clinic_id, id) ON DELETE CASCADE
);
CREATE INDEX idx_messages_conversation ON messages (conversation_id, created_at);
CREATE INDEX idx_messages_status ON messages (clinic_id, answer_status, created_at DESC);

CREATE TABLE message_citations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id   UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    message_id  UUID NOT NULL,
    chunk_id    UUID NOT NULL,
    rank        INT NOT NULL,
    score       REAL,
    FOREIGN KEY (clinic_id, message_id) REFERENCES messages (clinic_id, id) ON DELETE CASCADE,
    FOREIGN KEY (clinic_id, chunk_id)   REFERENCES chunks (clinic_id, id)   ON DELETE CASCADE
);
CREATE INDEX idx_citations_message ON message_citations (message_id);

CREATE TABLE message_feedback (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id   UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    message_id  UUID NOT NULL,
    rating      SMALLINT NOT NULL CHECK (rating IN (-1, 1)),
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (clinic_id, message_id) REFERENCES messages (clinic_id, id) ON DELETE CASCADE
);

-- ─────────────────────────────────────────
-- Owner insights
-- ─────────────────────────────────────────
CREATE TABLE unanswered_questions (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id                 UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    question_normalized       TEXT NOT NULL,      -- lowercased, trimmed, phone numbers / CNICs masked
    sample_question           TEXT NOT NULL,      -- also masked
    language                  TEXT,
    reason                    TEXT NOT NULL CHECK (reason IN ('not_in_docs','low_confidence','handed_off')),
    occurrences               INT NOT NULL DEFAULT 1,
    status                    TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','ignored')),
    resolved_by_document_id   UUID,
    first_asked_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_asked_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (clinic_id, question_normalized),
    FOREIGN KEY (clinic_id, resolved_by_document_id) REFERENCES documents (clinic_id, id)
);
CREATE INDEX idx_unanswered_open ON unanswered_questions (clinic_id, status, occurrences DESC);

-- ─────────────────────────────────────────
-- Quality (evals)
-- ─────────────────────────────────────────
CREATE TABLE eval_questions (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id             UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    key                   TEXT NOT NULL,           -- its id in evals/questions.jsonl (0005)
    question              TEXT NOT NULL,
    language              TEXT NOT NULL DEFAULT 'en',
    category              TEXT NOT NULL CHECK (category IN
                          ('fees','timings','test_prep','policy','medical_advice','emergency','out_of_scope','adversarial')),
    expected_behavior     TEXT NOT NULL CHECK (expected_behavior IN ('answer','not_in_docs','handoff','refuse')),
    expected_answer       TEXT,                    -- NULL when expected_behavior != 'answer'
    expected_document_id  UUID,                    -- matched by document title on each run
    UNIQUE (clinic_id, id),
    UNIQUE (clinic_id, key),                       -- each run upserts the file's questions
    FOREIGN KEY (clinic_id, expected_document_id) REFERENCES documents (clinic_id, id)
);

CREATE TABLE eval_runs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id    UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    label        TEXT NOT NULL,                    -- e.g. "hybrid + reranker, top_k=5"
    config       JSONB NOT NULL,                   -- model, chunk size, top_k, reranker on/off
    started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at  TIMESTAMPTZ,                      -- NULL while running (or if it was killed)
    question_count INT,                            -- set when it finishes (0005)
    error_count    INT,
    UNIQUE (clinic_id, id)
);

CREATE TABLE eval_results (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    clinic_id            UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
    run_id               UUID NOT NULL,
    question_id          UUID NOT NULL,
    actual_answer        TEXT,
    actual_behavior      TEXT CHECK (actual_behavior IN ('answer','not_in_docs','handoff','refuse')),
    retrieved_chunk_ids  UUID[],
    behavior_correct     BOOLEAN,                  -- did it answer/refuse/hand off as expected?
    answer_score         REAL CHECK (answer_score BETWEEN 0 AND 1),  -- LLM-judge score
    citation_hit         BOOLEAN,                  -- did the answer cite an expected document?
    latency_ms           INT,
    cost_usd             NUMERIC(10,6),
    error                TEXT,                     -- could not be run, even after retries (0005)
    judge_reason         TEXT,                     -- the judge's one-line explanation (0005)
    retrieval_rank       INT CHECK (retrieval_rank >= 0),  -- first chunk from an expected document; 0 = none (0007)
    context_score        REAL CHECK (context_score BETWEEN 0 AND 1),   -- judge: expected facts were retrieved (0007)
    grounded_score       REAL CHECK (grounded_score BETWEEN 0 AND 1),  -- judge: the answer sticks to them (0007)
    context_reason       TEXT,                     -- the judge's explanation of those two (0007)
    UNIQUE (run_id, question_id),
    FOREIGN KEY (clinic_id, run_id)      REFERENCES eval_runs (clinic_id, id)      ON DELETE CASCADE,
    FOREIGN KEY (clinic_id, question_id) REFERENCES eval_questions (clinic_id, id) ON DELETE CASCADE
);
CREATE INDEX idx_eval_results_run ON eval_results (run_id);

-- ─────────────────────────────────────────
-- Row-level security
-- ─────────────────────────────────────────
-- Same policy on every tenant table. FORCE also applies it to the table owner;
-- only superusers (migrations, scripts) bypass it.
DO $$
DECLARE t text;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'users','documents','chunks','conversations','messages','message_citations',
        'message_feedback','unanswered_questions','eval_questions','eval_runs','eval_results'
    ] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format(
            'CREATE POLICY tenant_isolation ON %I
                 USING (clinic_id = current_clinic_id())
                 WITH CHECK (clinic_id = current_clinic_id())', t);
    END LOOP;
END $$;

-- clinics: a request can only see and update its own clinic
ALTER TABLE clinics ENABLE ROW LEVEL SECURITY;
ALTER TABLE clinics FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON clinics
    USING (id = current_clinic_id())
    WITH CHECK (id = current_clinic_id());

-- The only ways to find a clinic before one is set. Return the ID only.
CREATE FUNCTION clinic_id_for_slug(p_slug text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT id FROM clinics WHERE slug = p_slug
$$;

CREATE FUNCTION clinic_id_for_clerk_org(p_org_id text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
    SELECT id FROM clinics WHERE clerk_org_id = p_org_id
$$;

-- ─────────────────────────────────────────
-- App role (password comes from the environment, set by the migration)
-- ─────────────────────────────────────────
CREATE ROLE clinic_app LOGIN PASSWORD '...' NOSUPERUSER NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO clinic_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO clinic_app;
REVOKE ALL ON alembic_version FROM clinic_app;
REVOKE EXECUTE ON FUNCTION clinic_id_for_slug(text), clinic_id_for_clerk_org(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION clinic_id_for_slug(text), clinic_id_for_clerk_org(text) TO clinic_app;
```

## Hybrid search query (vector + keyword, merged with RRF)

The `clinic_id` filters stay even though RLS would also apply: they let Postgres use the clinic indexes, and they are the first of the three layers.

```sql
WITH vec AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> CAST(:query_embedding AS halfvec)) AS rnk
    FROM chunks
    WHERE clinic_id = :clinic_id AND is_active
    ORDER BY embedding <=> CAST(:query_embedding AS halfvec)
    LIMIT 20
),
kw AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY ts_rank_cd(tsv, q) DESC) AS rnk
    FROM chunks, to_tsquery('simple', :keyword_query) q     -- e.g. 'dr | ahmed | fee'
    WHERE clinic_id = :clinic_id AND is_active AND tsv @@ q
    ORDER BY ts_rank_cd(tsv, q) DESC
    LIMIT 20
)
SELECT c.id, c.document_id, d.title AS document_title, c.content, c.page_number,
       c.section_title,
       COALESCE(1.0 / (60 + vec.rnk), 0) + COALESCE(1.0 / (60 + kw.rnk), 0) AS rrf_score
FROM chunks c
JOIN documents d ON d.clinic_id = c.clinic_id AND d.id = c.document_id
LEFT JOIN vec ON vec.id = c.id
LEFT JOIN kw  ON kw.id  = c.id
WHERE c.clinic_id = :clinic_id AND d.clinic_id = :clinic_id
  AND c.is_active AND d.is_active
  AND (vec.id IS NOT NULL OR kw.id IS NOT NULL)
ORDER BY rrf_score DESC, c.id
LIMIT 8;   -- grade_context then keeps the ones that answer the question (at most 5)
```

Built in `backend/app/services/retrieval/hybrid.py`. Two details:

- **Keyword side ORs the words.** `plainto_tsquery` ANDs every word, and a natural question ("What is Dr. Ahmed's fee?") almost never has all its words in one chunk, so the keyword side would usually find nothing. The app keeps the question's letters-and-digits words, drops a short English and Roman Urdu stopword list, and joins them with `|`. Chunks that match more words still rank higher. `'simple'` does no stemming ("fee" does not match "fees"); the vector side covers that.
- **Iterative index scans.** The query runs after `SET LOCAL hnsw.iterative_scan = relaxed_order`, so the shared HNSW index keeps scanning until it finds enough of this clinic's chunks.

## How the key features map to the schema

| Feature | How it works |
|---|---|
| Clinic isolation | `clinic_id` on every tenant table + RLS policy + composite foreign keys |
| Staff sign-in | Clerk token → `clinic_id_for_clerk_org()` → `set_config('app.clinic_id', …)` |
| Patient chat | `/c/{slug}` → `clinic_id_for_slug()`; conversation found by `(clinic_id, session_id hash)` |
| Citations with highlight | `message_citations` -> `chunks.page_number` + `chunks.bbox` |
| Upload a new fee list, answers update instantly | New `documents` row (`replaces_document_id`), old row and its chunks set `is_active = FALSE` |
| Unanswered questions log | Written when `answer_status` is `not_in_docs` or `handed_off`; repeats increment `occurrences` |
| Safe handoff | `intent` = `medical_advice` or `emergency` -> `answer_status` = `handed_off` |
| Eval dashboard | Aggregate `eval_results` by `run_id` and by `eval_questions.category` |
| Cost and latency stats | `messages.cost_usd`, `latency_ms`, token counts |

## Notes

- **Embeddings:** `halfvec(3072)` matches Google `gemini-embedding-001` at full size (migration `0003`). `halfvec` stores 16-bit floats: pgvector's HNSW index supports `vector` only up to 2000 dimensions, `halfvec` up to 4000, with almost no loss in search quality. Changing models means a migration and re-ingesting every document. Query vectors must be cast to `halfvec` so the index is used.
- **Keyword search config:** `'simple'` is used because Postgres has no built-in Urdu config. It works for Urdu and Roman Urdu tokens.
- **Keep `chunks.is_active` in sync:** do it in one transaction inside the ingestion service when a document is replaced or deleted.
- **Vector search with many clinics:** the HNSW index is shared by all clinics, so filtering by clinic after the index scan can return too few rows. pgvector 0.8's iterative index scans (`SET hnsw.iterative_scan = relaxed_order`) handle this.
- **Background jobs** (ingestion, evals) set `app.clinic_id` like a request does, and run as `clinic_app`.
- **Superusers bypass RLS.** Never point the API's `DATABASE_URL` at the `clinic` role.
- **Hosted Postgres in production:** the migration role is usually not a superuser there. Because tables use `FORCE ROW LEVEL SECURITY`, that role then needs `BYPASSRLS`, or the `SECURITY DEFINER` lookup functions (which run as it) will find no clinics.
- **Where it is built:** migrations `backend/alembic/versions/0002_tenant_isolation.py` and `0003_gemini_embeddings.py`; tests in `backend/tests/test_isolation.py`.
- **Evals** (migration `0005`): `eval_questions` is a per-clinic copy of `backend/evals/questions.jsonl`, upserted by `key` on every run. `retrieved_chunk_ids` holds what retrieval returned (top 8 by default); `citation_hit` is about what the answer *cited* (the graded passages), which is the stricter test.
- **Deleting a document** sets `is_active = FALSE` on it and its chunks instead of removing rows, so past answers keep their citations.
- **Scale:** HNSW is plenty for a demo-sized knowledge base. Nothing here needs changing until you reach hundreds of thousands of chunks.

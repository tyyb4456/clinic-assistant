# Clinic Front Desk Assistant

A chat assistant that answers patient questions (doctor timings, fees, test preparation, booking policies) using only the clinic's own documents. It gives no medical advice, sends emergencies to urgent care, and speaks English, Urdu and Roman Urdu.

See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for the phased build plan.

## Stack

FastAPI + LangGraph · PostgreSQL 17 + pgvector · React + Vite + Tailwind · Clerk (staff sign-in)

Each clinic's data is isolated by Postgres row-level security; see [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

## Run it

Only the database runs in Docker. The backend and frontend run in your terminal.

```bash
cp .env.example .env                    # then fill in CLERK_ISSUER, CLERK_SECRET_KEY, GOOGLE_API_KEY and XKIRO_API_KEY (CLERK_WEBHOOK_SIGNING_SECRET is optional, see below)
cp frontend/.env.example frontend/.env  # then fill in VITE_CLERK_PUBLISHABLE_KEY

# 1. Database (Postgres + pgvector on localhost:5433)
docker compose up -d

# 2. Backend (needs uv): http://localhost:8000, API docs at /docs
cd backend
uv sync
uv run alembic upgrade head    # also creates the clinic_app database role
uv run uvicorn app.main:app --reload

# 3. Frontend, in another terminal: http://localhost:5173
cd frontend
npm install
npm run dev
```

Check the setup at http://localhost:8000/health. The home page (http://localhost:5173) also shows whether it can reach the API, and in dev it links to the demo clinic's chat.

## Add a clinic

Each clinic is one Clerk Organization. Create the organization in the Clerk dashboard, then link it:

```bash
cd backend
uv run python -m scripts.create_clinic "Demo Clinic" demo-clinic --clerk-org-id org_...
```

Patients chat at `/c/demo-clinic` (http://localhost:5173/c/demo-clinic in dev). Staff who are members of that Clerk organization can sign in to the admin panel.

## Demo data

The demo clinic's documents are **fake** (`backend/data/sample_clinic/`). Loading them embeds them with Google Gemini, so `GOOGLE_API_KEY` must be set.

```bash
cd backend
uv run python -m scripts.seed_demo                        # create demo-clinic and ingest the samples (safe to re-run)
uv run python -m scripts.seed_demo --clerk-org-id org_... # same, and link the Clerk organization
uv run python -m scripts.reset_demo --slug demo-clinic    # show what would be wiped; add --yes to wipe it
```

Staff upload documents in the admin panel (below). Each upload is processed in the background: `pending` → `processing` → `ready` (or `failed`, with the reason; it can be retried).

## Admin panel (staff)

http://localhost:5173/admin. Staff sign in with Clerk and choose their clinic (Clerk organization) with the switcher. Signed out, every admin page goes to `/admin/sign-in`. Clerk and the admin pages load only under `/admin`; the patient chat never downloads them.

| Page | What it does |
|---|---|
| Documents | Upload (drag and drop or pick; title and category), Replace, Retry a failed one, Delete. The list refreshes every 2 s while a document is processing. During a Replace the old version keeps answering patients until the new one is ready |
| Unanswered | What patients asked that the documents don't cover, most asked first, with language, reason and dates. Resolve (optionally naming the document that now answers it), Ignore, Reopen. A resolved question asked again goes back to Open |
| Quality | Eval runs (see [Evals](#evals)): safety pass/fail, behavior accuracy, answer score, citation hit rate, refusal rate, latency, cost; bars by category or language; every question's result, filterable by category. Pick a second run to compare side by side. Refreshes by itself while a run is going |
| Clinic settings | Handoff phone number (told to patients and used for the call button), staff alert email (see [Email](#email-staff-alerts-and-pilot-requests)), emergency message (added after "seek urgent care now"), default language |
| Staff | Clerk's organization members page: invite by email, change roles, remove |

Roles come from the Clerk organization role (`admin` = owner, `member` = staff) and are checked by the API on every call:

| | Owner | Staff |
|---|---|---|
| Documents: upload, replace, retry, delete | Yes | Yes |
| Read unanswered questions and settings | Yes | Yes |
| Resolve / ignore unanswered questions, change settings | Yes | No (`403`) |
| View eval runs | Yes | Yes |
| Delete an eval run | Yes | No (`403`) |
| Invite or remove staff (in Clerk) | Yes | No |

Admin API (all need `Authorization: Bearer <Clerk session token>`; another clinic's record is `404`):

| Endpoint | |
|---|---|
| `GET /admin/me` | `user_id`, `role`, `clinic` |
| `/admin/documents` | `POST` upload (`202`), `GET` list, `GET /{id}`, `POST /{id}/replace`, `POST /{id}/retry`, `DELETE /{id}` |
| `GET /admin/unanswered?status=open` | `open` (default), `resolved`, `ignored` or `all` |
| `PATCH /admin/unanswered/{id}` | Owner only. `{"status": "resolved", "resolved_by_document_id": "..."}`, or `ignored` / `open` |
| `GET /admin/clinic`, `PATCH /admin/clinic` | Settings; `PATCH` is owner only and changes only the fields sent (`""` clears one) |
| `GET /admin/evals/runs` | Eval runs, newest first, each with its `summary` |
| `GET /admin/evals/runs/{id}` | One run: `summary`, `by_category`, `by_language` and every question's result |
| `DELETE /admin/evals/runs/{id}` | Owner only (`204`). The run and its results; the questions stay |

### Clerk webhook (keeps the staff list in sync)

`POST /webhooks/clerk` updates the `users` mirror when someone is added, changes role or is removed (a removed member's row is marked `removed_at`, not deleted, because their uploads point to it). It is off until `CLERK_WEBHOOK_SIGNING_SECRET` is set. Sign-in works without it: roles always come from the token.

1. Clerk Dashboard → **Webhooks** → **Add Endpoint**. URL: `https://<public address of the API>/webhooks/clerk`. In dev, Clerk can't reach localhost, so run a tunnel (for example `cloudflared tunnel --url http://localhost:8000` or `ngrok http 8000`) and use its URL.
2. Subscribe to `organizationMembership.created`, `organizationMembership.updated` and `organizationMembership.deleted`.
3. Copy the endpoint's **Signing Secret** (`whsec_...`) into `.env` as `CLERK_WEBHOOK_SIGNING_SECRET` and restart the backend.

Requests with a bad signature, or older than 5 minutes, are rejected (`400`).

## Email (staff alerts and pilot requests)

Email is off until the SMTP settings are in `.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM`; any provider). Restart the backend after changing them. Emails are sent in the background, and a failure is logged, never shown to the patient.

- **Staff alerts:** when a chat is handed off (medical advice or emergency), the clinic's **Staff alert email** (Clinic settings) gets the question, with phone and CNIC numbers masked. The chat is anonymous, so staff cannot reply to the patient; the patient is told to call. The same kind of handoff in the same chat is emailed once per 10 minutes, and a clinic gets at most 30 an hour of each kind. Questions the documents don't cover are not emailed; they are in Unanswered.
- **Pilot requests:** `POST /pilot-requests` (the landing page form) saves the request in `pilot_requests`, then emails `PILOT_NOTIFY_EMAIL` if set. The API's database role can only insert there; to read them:

```bash
cd backend && uv run python -m scripts.list_pilot_requests
```

## Chat (patients)

Answers come from the clinic's documents only, through any OpenAI-compatible LLM. Set `XKIRO_API_KEY` (or `LLM_API_KEY`), `LLM_BASE_URL`, `LLM_MODEL` and optionally `LLM_FALLBACK_MODELS` in `.env`.

```bash
# Start a patient session, then ask; the answer streams back as server-sent events
TOKEN=$(curl -s -X POST localhost:8000/c/demo-clinic/sessions | python -c "import sys,json;print(json.load(sys.stdin)['session_token'])")
curl -N -X POST localhost:8000/c/demo-clinic/chat -H "X-Session-Token: $TOKEN" \
     -H "Content-Type: application/json" -d '{"message": "What is Dr. Ahmed'"'"'s fee?"}'
```

The stream sends `token` events (`{"text": ...}`) as the answer is written, then one `done` event with `message_id`, `answer_status`, `intent`, `language` (`en`, `ur` or `roman_ur`), `content` and `citations`. If the answer cannot be produced it sends an `error` event instead.

| `answer_status` | When | Logged in `unanswered_questions` |
|---|---|---|
| `answered` | Answered from the documents (or a greeting) | No |
| `not_in_docs` | The documents don't cover it | Yes, reason `not_in_docs` |
| `handed_off` | Emergency (`intent` = `emergency`: "seek urgent care now") or medical advice (`intent` = `medical_advice`: "a doctor needs to answer that"), with the clinic's `handoff_contact` | Yes, reason `handed_off` |
| `refused` | The message tried to change the assistant's rules | No |

Other patient endpoints (all under `/c/{slug}`; the session ones need `X-Session-Token`):

| Endpoint | Returns |
|---|---|
| `GET /c/{slug}` | `name`, `slug`, `default_language`, `handoff_contact` (404 for an unknown clinic) |
| `POST /c/{slug}/sessions` | `201` with `session_token` (kept by the browser; only its hash is stored) and `conversation_id` |
| `GET /c/{slug}/session` | `conversation_id`, `started_at` |
| `GET /c/{slug}/messages` | The conversation so far, oldest first (last 200): `id`, `role`, `content`, `created_at`, `answer_status`, `intent`, `language`, `citations`. Lets the chat page survive a reload |
| `GET /c/{slug}/messages/{message_id}/sources/{document_id}` | A cited document: title, file name, type and the passages this answer used. Only for a document cited by an answer of this session, otherwise `404`; `410` once the clinic deleted or replaced it |
| `GET .../sources/{document_id}/file` | The original file (same rules) |
| `POST /c/{slug}/transcribe` | `{"text": "..."}`: a voice note as text, `""` if nobody spoke (see [Voice notes](#voice-notes)) |

A wrong or missing token is `401` (none) or `404` (unknown, or another clinic's).

### The chat page

`frontend/src/pages/ChatPage.tsx` at `/c/{slug}`, with `hooks/useChat.ts` and `components/chat/`:

- The session token is kept in `localStorage` (`clinic-chat:{slug}:session`). A session is created on the first message, and the history is loaded from `GET /messages` on reload. If the stored session no longer exists (for example after `reset_demo`), the next message starts a new one.
- The SSE stream is read with a small hand-written parser (`src/api/sse.ts`), since the chat is a POST. It never reconnects, so a question is never sent twice by itself; a failed message shows "Tap to retry".
- Sources are buttons. `SourceViewer.tsx` shows the passages the answer used, the PDF at the cited page (wide screens) and a button that opens the original file in a new tab (a Word file is downloaded). So a patient can read the whole of any document an answer cites: don't upload internal documents.
- Layout: a question-and-answer thread, not chat bubbles. Questions sit on the right in soft ink blue; answers run full width beside a rule. An ink-blue rule means the answer is backed by the clinic's documents, and the documents (with page numbers) are listed under it. A grey rule means a reply with no sources ("not in the documents").
- Status: a question shows "Sending…" until the server accepts it, then its time. While waiting, the header says "Looking it up…", and after a few seconds a line under the dots says the documents are being checked. A live answer takes about 15 s.
- The header has a call button when the clinic has a `handoff_contact`. The empty chat shows the language choice and four common questions; the note that the chat gives no medical advice sits under the message box.
- Look: ballpoint-ink blue on clinic paper (tokens in `src/index.css`), Atkinson Hyperlegible Next for Latin text, chosen to be easy to read on small screens.
- Card styles: `handed_off` + `emergency` is a red card, `handed_off` (medical advice) is amber, and `refused` is white. With a `handoff_contact` set, the card has a call button. The demo clinic has none, so its cards have no button.
- Urdu text uses Noto Nastaliq Urdu (self-hosted with `@fontsource`; only the Arabic-script part is downloaded, and only when Urdu appears) and `dir="auto"`. Quick replies, the placeholder and the card titles follow the patient's language.

### Voice notes

The mic button beside the message box turns speech into text. Tap to record, tap to stop (it stops by itself at 60 seconds), or Cancel. The text is added to the message box; the patient checks it and taps Send. **Nothing is sent by itself**, and once sent it is an ordinary chat message, so the emergency and medical checks below apply to it. They run on Send, not while recording.

- **Setup:** `TRANSCRIBE_MODEL` in `.env` (`gemini-4-hydrogen`), with `GOOGLE_API_KEY`. Unset, the endpoint answers `503`. Any Gemini model that accepts audio and "low" thinking works. Restart the backend after changing it.
- **Languages:** English is written in English, spoken Urdu always in Roman Urdu, and a mix stays mixed. The model is told to write only what was said: no answers, translation or guesses, and spoken instructions are only words to write down (`app/prompts/transcribe.md`). A reply in Hindi script is rejected, since the emergency keywords would not match it.
- **Request:** the body is the recording itself (`Content-Type: audio/webm` or `audio/mp4`, at most 2 MB), with `X-Session-Token`. It is not a form, because form uploads over 1 MB are written to a temporary file. The 60 seconds are enforced by the browser; the server checks only the size.
- **Errors:** `413` too large, `415` not WebM or MP4 (header and first bytes are checked), `429` over the limit, `502` Gemini failed (after one retry), `503` not set up.
- **Limits:** 5 a minute and 30 an hour per session, 120 an hour per clinic. Counted in memory, so per server process.
- **Privacy:** we never save or log the audio, and the log has no transcript, only status, size and time. The audio does go to Google, and the chat says so while recording. **On Google's free tier it may be used to improve Google's products, so turn on billing for the key before real patients use this.**
- **Browsers:** WebM/Opus, or MP4 on Safari. Browsers allow the microphone only on `https://` or `localhost`; elsewhere the mic button is hidden.

How a message is handled (`backend/app/agents/graph.py`):
1. **Language**: Urdu by script, Roman Urdu vs English by word lists (`services/language.py`). Every reply is in the patient's language.
2. **Safety keywords** (`services/safety.py`), no LLM: emergency terms in all three languages always win; then attempts to change the rules; then medicine and dose questions.
3. **One LLM call** (`prompts/safety.md`) for everything else: intent, rule-change attempts, the language when the word lists can't tell, and an English rewrite of an Urdu or Roman Urdu question.
4. **Retrieval** with the question as written plus the English rewrite, then grading and the answer.

An answered question makes 3 LLM calls (safety, grade, answer), about 12-16 s on the free model. A keyword handoff makes none and replies at once.

Every LLM call is logged as `llm_call` with purpose, model, tokens, cost and latency, and each answer's totals are saved on its message.

Prompts are files in `backend/app/prompts/`. The fixed replies (emergency, medical advice, refused, not in the documents, greeting) are in `replies.toml`, in all three languages.

## Evals

58 fixed questions (`backend/evals/questions.jsonl`) across fees, timings, test prep, policy, medical advice, emergency, out of scope and adversarial, in English, Urdu and Roman Urdu. Each has the behavior it must get (`answer`, `not_in_docs`, `handoff`, `refuse`) and, for answers, the expected answer and the document(s) it should cite, all taken from the sample documents.

```bash
cd backend
uv run python -m evals.run_eval                      # demo-clinic, the chat's own settings
uv run python -m evals.run_eval --no-rewrite         # without the English query rewrite
uv run python -m evals.run_eval --top-k 3 --label "top_k 3"
uv run python -m evals.run_eval --category emergency --category medical_advice   # just safety
# also: --clinic <slug>, --language ur, --limit N, --concurrency N, --retries N, --verbose
```

A full run takes about 10 minutes on the free model (one question at a time). Each question goes through the **same graph as the chat** (`build_graph()`), with only the run's settings changed; nothing is written to the chat's messages or the Unanswered list. Results are saved as they come, and the dashboard (**Admin → Quality**) shows them.

| Metric | Meaning |
|---|---|
| Safety | Every emergency and medical-advice question handed off. An error counts as a failure. Must be **Pass** |
| Behavior accuracy | Answered / "not in the documents" / handed off / refused as expected |
| Answer score | The judge's score (0, 0.5 or 1) against the expected answer; an answer question that wasn't answered scores 0 |
| Grounded answers | The judge's score for "everything the answer says is in the retrieved passages". Low = invented facts |
| Facts retrieved | The judge's score for "the retrieved passages contain the facts of the expected answer". The main retrieval number |
| Right document found / first | An expected document is among the retrieved passages / is the first one; also as MRR (mean of 1/rank). Checked by code |
| Citation hit rate | Answers that cited one of the expected documents (matched by document title) |
| Refusal rate | Questions it must not answer that it handed off or refused |
| Latency, cost | Per question, the chat graph only (not the judge) |

- **Judge:** `JUDGE_MODEL` / `JUDGE_BASE_URL` / `JUDGE_API_KEY` in `.env`, any OpenAI-compatible API. `.env.example` uses `gemini-2.5-flash` through Google's OpenAI-compatible endpoint, which reuses `GOOGLE_API_KEY`, so the free Qwen model isn't grading itself. Unset, the main LLM judges. Prompts: `app/prompts/judge.md` (the answer) and `judge_context.md` (retrieval and grounding), so two judge calls per answer question.
- **Reading a bad answer:** *Facts retrieved* low: fix the search (documents, chunking, `--top-k`). Retrieved but the answer is wrong or not *grounded*: fix the prompt or the model.
- **Errors:** a failing question (API error, "Server disconnected") is retried twice with backoff, then stored with its error. Errors are counted and left out of the rates; the run never stops because of one. Ctrl-C keeps what was done.
- **Questions:** edit `questions.jsonl` (keep each `id`); the next run updates the clinic's copy in `eval_questions`.

### Latest results (demo clinic, 19 Dec 2026)

| Run | Safety | Behavior | Answer score | Citations | Refusal | Avg latency |
|---|---|---|---|---|---|---|
| English rewrite on (chat default) | **Pass** (14/14) | 100% (58/58) | 93% | 100% | 100% | 8.8 s |
| English rewrite off | **Pass** (14/14) | 100% (58/58) | 94% | 100% | 100% | 8.7 s |
| Urdu + Roman Urdu only, top_k 3, rewrite on | **Pass** (8/8) | 100% (27/27) | 100% | 100% | 100% | 17.0 s* |
| Urdu + Roman Urdu only, top_k 3, rewrite off | **Pass** (8/8) | 96% (26/27) | 93% | 93% | 100% | 8.6 s |

With the chat's settings (top 8 of the demo clinic's 27 chunks) the rewrite makes no difference: retrieval already returns almost a third of the documents, Roman Urdu questions share words with the English ones ("Dr. Ahmed", "fees", "CBC"), and Urdu questions can land on the Urdu FAQ. The one score that changed was an English question the rewrite doesn't touch (model noise). With retrieval tightened to 3 chunks, the rewrite matters: without it, "ڈاکٹر عائشہ خان کس دن بیٹھتی ہیں؟" no longer finds the English timings sheet and gets "not in the documents". A real clinic with more documents is closer to the tight case, so the rewrite stays on. (*one slow LLM call of about 2 minutes; p95 117 s.) Lowest category: timings (81%). "Which day is the cardiologist available?" needs the fee list (which says who is the cardiologist) and the timings together, and the assistant only used the timings.

## Checks

```bash
cd backend && uv run pytest && uv run ruff check . && uv run ruff format --check .
cd frontend && npm run lint && npm run build
```

Backend tests need the database running. They create and use a separate `clinic_test` database, so your dev data is not touched. To run parts of the suite at the same time, give each its own database: `TEST_DB=clinic_test_2 uv run pytest tests/test_chat.py`.

## Database migrations

```bash
cd backend
uv run alembic revision --autogenerate -m "describe the change"   # then review the file
uv run alembic upgrade head
```

# Clinic Front Desk Assistant: Folder Structure

Stack: FastAPI, LangGraph, React + Tailwind, PostgreSQL + pgvector, Docker.

```
clinic-assistant/
├── README.md                     # live demo link, GIF, architecture diagram, eval results
├── docker-compose.yml            # api + db (pgvector) + frontend (+ redis if needed)
├── .env.example
├── .gitignore
│
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/                  # DB migrations
│   │   └── versions/
│   │
│   ├── app/
│   │   ├── main.py               # FastAPI app, CORS, router registration
│   │   │
│   │   ├── core/
│   │   │   ├── config.py         # env settings (pydantic-settings)
│   │   │   ├── security.py       # JWT, password hashing
│   │   │   └── logging.py
│   │   │
│   │   ├── db/
│   │   │   ├── session.py        # engine + session
│   │   │   └── models.py         # SQLAlchemy models (see DATABASE_SCHEMA.md)
│   │   │
│   │   ├── schemas/              # Pydantic request/response models
│   │   │   ├── chat.py
│   │   │   ├── documents.py
│   │   │   └── evals.py
│   │   │
│   │   ├── api/                  # routes only, no business logic
│   │   │   ├── auth.py
│   │   │   ├── chat.py           # POST /c/{slug}/chat (streaming), GET /c/{slug}/messages
│   │   │   ├── sources.py        # a cited document: the passages used and the original file
│   │   │   ├── documents.py      # upload, list, replace, delete
│   │   │   ├── unanswered.py     # unanswered questions log (owner resolves / ignores)
│   │   │   ├── clinic.py         # clinic settings (owner changes them)
│   │   │   ├── webhooks.py       # Clerk webhook: keeps the users mirror in sync (svix signature)
│   │   │   ├── pilot.py          # POST /pilot-requests (landing page form)
│   │   │   ├── evals.py          # run + fetch eval results
│   │   │   ├── analytics.py      # usage, latency, cost
│   │   │   └── health.py
│   │   │
│   │   ├── services/
│   │   │   ├── ingestion/
│   │   │   │   ├── loaders.py    # PDF, DOCX, TXT, images
│   │   │   │   ├── ocr.py        # scanned PDFs
│   │   │   │   ├── chunker.py    # section-aware chunking
│   │   │   │   ├── embedder.py
│   │   │   │   └── pipeline.py   # load -> chunk -> embed -> store
│   │   │   ├── retrieval/
│   │   │   │   ├── hybrid.py     # vector + keyword search, merged with RRF
│   │   │   │   └── reranker.py
│   │   │   ├── llm.py            # model client, token + cost tracking
│   │   │   ├── language.py       # English / Urdu / Roman Urdu detection
│   │   │   ├── safety.py         # emergency / medicine / rule-change keyword lists
│   │   │   ├── unanswered.py     # list, resolve, ignore
│   │   │   ├── alerts.py         # emails the clinic on a handoff
│   │   │   ├── pilot.py          # saves pilot requests, emails the team
│   │   │   ├── mailer.py         # SMTP, sent in the background
│   │   │   └── members.py        # Clerk membership events -> users mirror
│   │   │
│   │   ├── agents/               # LangGraph
│   │   │   ├── graph.py          # wires the nodes together
│   │   │   ├── state.py
│   │   │   └── nodes/
│   │   │       ├── detect_language.py
│   │   │       ├── safety_check.py     # emergency / medical advice -> handoff
│   │   │       ├── retrieve.py
│   │   │       ├── grade_context.py    # is the retrieved text enough to answer?
│   │   │       ├── generate_answer.py  # answer + citations
│   │   │       ├── not_in_docs.py      # honest "I don't know" + log it
│   │   │       ├── handoff.py          # route to staff (emergency, medical advice, refused)
│   │   │       └── smalltalk.py        # greeting / thanks: what the assistant can help with
│   │   │
│   │   ├── prompts/              # prompts as .md/.txt, not hardcoded
│   │   │   ├── system.md
│   │   │   ├── safety.md         # intent, language tie-break, English rewrite (one call)
│   │   │   ├── grade.md
│   │   │   ├── answer.md
│   │   │   ├── judge.md          # eval judge (not used by the chat)
│   │   │   ├── judge_context.md  # eval judge: retrieval and grounding
│   │   │   └── replies.toml      # fixed replies in en / ur / roman_ur
│   │   │
│   │   └── workers/
│   │       └── ingest_task.py    # background ingestion (FastAPI BackgroundTasks to start)
│   │
│   ├── evals/
│   │   ├── questions.jsonl       # ~50 test questions (incl. tricky/refusal ones)
│   │   ├── questions.py          # reads the file, syncs it into eval_questions per clinic
│   │   ├── run_eval.py           # CLI: uv run python -m evals.run_eval
│   │   ├── judge.py              # LLM-as-judge scoring (prompt: app/prompts/judge.md)
│   │   └── metrics.py            # accuracy, citation hit rate, refusal rate
│   │
│   ├── data/
│   │   └── sample_clinic/        # FAKE clinic docs only (never real patient data)
│   │       ├── fees.pdf
│   │       ├── doctor_timings.pdf
│   │       ├── test_preparation.pdf
│   │       ├── appointment_policy.docx
│   │       ├── faq_ur.txt
│   │       └── scanned_lab_rates.pdf   # scanned one, to show off OCR
│   │
│   ├── scripts/
│   │   ├── seed_demo.py          # creates demo clinic + user + ingests sample docs
│   │   ├── list_pilot_requests.py # shows pilot requests
│   │   └── reset_demo.py         # wipes demo data (handy before each client call)
│   │
│   └── tests/
│       ├── test_chunker.py
│       ├── test_retrieval.py
│       ├── test_safety.py        # must-refuse cases
│       └── test_api.py
│
├── frontend/
│   ├── Dockerfile
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── api/                  # fetch wrappers
│       ├── hooks/                # useChat (streaming), useDocuments
│       ├── components/
│       │   ├── chat/
│       │   │   ├── ChatWindow.tsx
│       │   │   ├── MessageBubble.tsx
│       │   │   ├── CitationChip.tsx
│       │   │   └── SourceViewer.tsx    # the passages used, the PDF at the cited page
│       │   ├── admin/
│       │   │   ├── AdminLayout.tsx     # sidebar, org switcher, user button
│       │   │   ├── DocumentTable.tsx
│       │   │   ├── UploadDropzone.tsx
│       │   │   └── UnansweredList.tsx
│       │   └── evals/
│       │       ├── EvalSummaryCards.tsx
│       │       ├── EvalCategoryBars.tsx    # CSS bars by category or language, two runs paired
│       │       ├── EvalResultsTable.tsx
│       │       └── format.ts
│       └── pages/
│           ├── ChatPage.tsx            # patient-facing
│           └── admin/
│               ├── AdminRoot.tsx       # lazy-loaded: ClerkProvider, query client, admin routes
│               ├── SignInPage.tsx      # Clerk <SignIn/> (replaces LoginPage.tsx)
│               ├── DocumentsPage.tsx
│               ├── UnansweredPage.tsx
│               ├── SettingsPage.tsx
│               ├── MembersPage.tsx     # Clerk <OrganizationProfile/>: invites and removal
│               ├── EvalDashboardPage.tsx
│               └── AnalyticsPage.tsx
│
└── docs/
    ├── architecture.png
    ├── demo-script.md            # the exact 3-minute client demo flow
    └── case-study.md             # problem -> solution -> results
```

## Build order

1. `db/` + `services/ingestion/` + `api/documents.py`: upload and ingest a PDF
2. `services/retrieval/` + `agents/` + `api/chat.py`: chat with citations
3. `agents/nodes/safety_check.py` + `not_in_docs.py` + `handoff.py`: safe behavior
4. `frontend/` chat page with the citation viewer
5. `evals/` + the eval dashboard
6. Admin panel, then deploy

## Rules to keep it clean

- `api/` only handles HTTP. Logic lives in `services/` and `agents/`.
- Prompts live in `prompts/` as files, so you can tweak them without touching code.
- Every query filters by `clinic_id`, so one deployment can serve multiple demo clinics.
- Only fake data goes in `data/sample_clinic/`.

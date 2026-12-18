# Clinic Front Desk Assistant

A chat assistant that answers patient questions (doctor timings, fees, test preparation, booking policies) using only the clinic's own documents. It gives no medical advice, sends emergencies to urgent care, and speaks English, Urdu and Roman Urdu.

See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for the phased build plan.

## Stack

FastAPI + LangGraph · PostgreSQL 17 + pgvector · React + Vite + Tailwind · Clerk (staff sign-in)

Each clinic's data is isolated by Postgres row-level security; see [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md).

## Run it

Only the database runs in Docker. The backend and frontend run in your terminal.

```bash
cp .env.example .env                    # then fill in CLERK_ISSUER, CLERK_SECRET_KEY and GOOGLE_API_KEY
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

Check the setup at http://localhost:8000/health. The chat page also shows whether it can reach the API.

## Add a clinic

Each clinic is one Clerk Organization. Create the organization in the Clerk dashboard, then link it:

```bash
cd backend
uv run python -m scripts.create_clinic "Demo Clinic" demo-clinic --clerk-org-id org_...
```

Patients chat at `/c/demo-clinic`. Staff who are members of that Clerk organization can sign in to the admin panel.

## Demo data

The demo clinic's documents are **fake** (`backend/data/sample_clinic/`). Loading them embeds them with Google Gemini, so `GOOGLE_API_KEY` must be set.

```bash
cd backend
uv run python -m scripts.seed_demo                        # create demo-clinic and ingest the samples (safe to re-run)
uv run python -m scripts.seed_demo --clerk-org-id org_... # same, and link the Clerk organization
uv run python -m scripts.reset_demo --slug demo-clinic    # show what would be wiped; add --yes to wipe it
```

Staff upload documents through `/admin/documents` (see http://localhost:8000/docs). Each upload is processed in the background: `pending` → `processing` → `ready` (or `failed`, with the reason; `POST /admin/documents/{id}/retry` tries again).

## Checks

```bash
cd backend && uv run pytest && uv run ruff check . && uv run ruff format --check .
cd frontend && npm run lint && npm run build
```

Backend tests need the database running. They create and use a separate `clinic_test` database, so your dev data is not touched.

## Database migrations

```bash
cd backend
uv run alembic revision --autogenerate -m "describe the change"   # then review the file
uv run alembic upgrade head
```

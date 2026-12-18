# Clinic Front Desk Assistant

A chat assistant that answers patient questions (doctor timings, fees, test preparation, booking policies) using only the clinic's own documents. It gives no medical advice, sends emergencies to urgent care, and speaks English, Urdu and Roman Urdu.

See [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for the phased build plan.

## Stack

FastAPI + LangGraph · PostgreSQL 17 + pgvector · React + Vite + Tailwind

## Run it

Only the database runs in Docker. The backend and frontend run in your terminal.

```bash
cp .env.example .env

# 1. Database (Postgres + pgvector on localhost:5433)
docker compose up -d

# 2. Backend (needs uv): http://localhost:8000, API docs at /docs
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload

# 3. Frontend, in another terminal: http://localhost:5173
cd frontend
npm install
npm run dev
```

Check the setup at http://localhost:8000/health. The chat page also shows whether it can reach the API.

## Checks

```bash
cd backend && uv run pytest && uv run ruff check . && uv run ruff format --check .
cd frontend && npm run lint && npm run build
```

Backend tests need the database running.

## Database migrations

```bash
cd backend
uv run alembic revision --autogenerate -m "describe the change"   # then review the file
uv run alembic upgrade head
```

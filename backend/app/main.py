from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    admin,
    chat,
    clinic,
    documents,
    evals,
    health,
    patient,
    pilot,
    sources,
    transcribe,
    unanswered,
    webhooks,
)
from app.core.config import get_settings
from app.core.logging import setup_logging
from app.db.session import engine
from app.prompts import get_prompts, get_replies
from app.services import mailer

settings = get_settings()
setup_logging(settings.log_level)


@asynccontextmanager
async def lifespan(_: FastAPI):
    get_prompts()  # read the prompt files now, so a missing one stops startup
    get_replies()
    yield
    await mailer.drain()
    await engine.dispose()


app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(patient.router)
app.include_router(chat.router)
app.include_router(sources.router)
app.include_router(transcribe.router)
app.include_router(admin.router)
app.include_router(documents.router)
app.include_router(unanswered.router)
app.include_router(clinic.router)
app.include_router(evals.router)
app.include_router(webhooks.router)
app.include_router(pilot.router)

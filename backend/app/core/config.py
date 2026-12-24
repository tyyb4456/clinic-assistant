from functools import lru_cache

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


def _split(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


class Settings(BaseSettings):
    """App settings, read from environment variables or a .env file."""

    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    app_name: str = "Clinic Front Desk Assistant"
    environment: str = "development"
    log_level: str = "INFO"

    # The API connects as clinic_app, which is subject to row-level security.
    # Never point this at a superuser: superusers bypass RLS.
    database_url: str = "postgresql+asyncpg://clinic_app:clinic_app@localhost:5433/clinic"
    # Migrations and admin scripts connect as the owner role.
    migration_database_url: str = "postgresql+asyncpg://clinic:clinic@localhost:5433/clinic"
    # Password the migration gives the clinic_app role. Must match DATABASE_URL.
    app_db_password: str = "clinic_app"

    # LLM: any OpenAI-compatible API (e.g. xkiro). Model names come from .env, never code.
    # The key is read from LLM_API_KEY, or XKIRO_API_KEY if that is unset. Deliberately not
    # OPENAI_API_KEY: a machine-wide one would silently override the key in .env.
    llm_api_key: str = Field(
        default="", validation_alias=AliasChoices("LLM_API_KEY", "XKIRO_API_KEY")
    )
    llm_base_url: str = ""  # empty = OpenAI itself
    llm_model: str = ""
    llm_fallback_models: str = ""  # comma-separated, tried in order if the main model fails
    llm_timeout_seconds: float = 60.0
    llm_max_retries: int = 2  # per model, on rate limits and server errors
    # USD per million tokens, as JSON: {"model": [input, output]}. Models ending in ":free"
    # cost 0; any other model without a price is recorded with an unknown (NULL) cost.
    llm_prices: dict[str, tuple[float, float]] = Field(default_factory=dict)

    # Eval judge (evals/judge.py): any OpenAI-compatible API, ideally not the model being
    # graded. Unset JUDGE_MODEL = the main LLM grades itself. With Google's endpoint
    # (https://generativelanguage.googleapis.com/v1beta/openai/) and no JUDGE_API_KEY,
    # GOOGLE_API_KEY is used.
    judge_model: str = ""
    judge_base_url: str = ""
    judge_api_key: str = ""

    # Embeddings: Google Gemini. The vector size is fixed by the chunks.embedding column
    # (app.db.models.EMBEDDING_DIM); changing the model's size needs a migration.
    google_api_key: str = ""
    embedding_model: str = "gemini-embedding-001"
    embedding_batch_size: int = 50
    embedding_max_retries: int = 5

    # Voice notes in the patient chat (speech to text): a Gemini model that accepts audio,
    # with GOOGLE_API_KEY. Unset: voice notes are off.
    transcribe_model: str = ""

    # Clerk (staff sign-in). The issuer is the instance's Frontend API URL.
    clerk_issuer: str = ""
    clerk_secret_key: str = ""
    # Browser origins allowed in a token's azp claim. Defaults to CORS_ORIGINS.
    clerk_authorized_parties: str = ""
    # Signing secret of the Clerk webhook endpoint (whsec_...). Unset: the webhook is off.
    clerk_webhook_signing_secret: str = ""

    # Where uploaded documents are stored, and the largest upload accepted
    upload_dir: str = "storage/uploads"
    max_upload_mb: int = 20

    # Email (staff alerts and pilot requests): any SMTP provider. Unset SMTP_HOST: email off.
    # Port 465 uses TLS from the start; any other port upgrades with STARTTLS.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    smtp_starttls: bool = True  # turn off only for a local test server
    # Who hears about "Book a free pilot" requests from the landing page
    pilot_notify_email: str = ""
    # Public address of the frontend, for links in emails. Defaults to the first CORS origin.
    app_url: str = ""

    # Comma-separated list of allowed frontend origins
    cors_origins: str = Field(default="http://localhost:5173")

    @property
    def cors_origin_list(self) -> list[str]:
        return _split(self.cors_origins)

    @property
    def app_url_resolved(self) -> str:
        return (self.app_url or next(iter(self.cors_origin_list), "")).rstrip("/")

    @property
    def llm_model_list(self) -> list[str]:
        """The main model first, then the fallbacks."""
        return [m for m in [self.llm_model.strip(), *_split(self.llm_fallback_models)] if m]

    @property
    def judge_api_key_resolved(self) -> str:
        if self.judge_api_key:
            return self.judge_api_key
        if "generativelanguage.googleapis.com" in self.judge_base_url:
            return self.google_api_key
        return self.llm_api_key

    @property
    def clerk_authorized_party_list(self) -> list[str]:
        return _split(self.clerk_authorized_parties) or self.cors_origin_list

    @property
    def clerk_jwks_url(self) -> str:
        return f"{self.clerk_issuer.rstrip('/')}/.well-known/jwks.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()

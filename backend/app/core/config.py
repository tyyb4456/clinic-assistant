from functools import lru_cache

from pydantic import Field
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

    # LLM + embeddings (used from Phase 1 onwards)
    openai_api_key: str = ""
    llm_model: str = ""
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 1536

    # Clerk (staff sign-in). The issuer is the instance's Frontend API URL.
    clerk_issuer: str = ""
    clerk_secret_key: str = ""
    # Browser origins allowed in a token's azp claim. Defaults to CORS_ORIGINS.
    clerk_authorized_parties: str = ""

    # Where uploaded documents are stored
    upload_dir: str = "storage/uploads"

    # Comma-separated list of allowed frontend origins
    cors_origins: str = Field(default="http://localhost:5173")

    @property
    def cors_origin_list(self) -> list[str]:
        return _split(self.cors_origins)

    @property
    def clerk_authorized_party_list(self) -> list[str]:
        return _split(self.clerk_authorized_parties) or self.cors_origin_list

    @property
    def clerk_jwks_url(self) -> str:
        return f"{self.clerk_issuer.rstrip('/')}/.well-known/jwks.json"


@lru_cache
def get_settings() -> Settings:
    return Settings()

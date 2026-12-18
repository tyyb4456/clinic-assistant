from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """App settings, read from environment variables or a .env file."""

    model_config = SettingsConfigDict(env_file=(".env", "../.env"), extra="ignore")

    app_name: str = "Clinic Front Desk Assistant"
    environment: str = "development"
    log_level: str = "INFO"

    # Async SQLAlchemy URL, e.g. postgresql+asyncpg://user:pass@host:5432/db
    database_url: str = "postgresql+asyncpg://clinic:clinic@localhost:5433/clinic"

    # LLM + embeddings (used from Phase 1 onwards)
    openai_api_key: str = ""
    llm_model: str = ""
    embedding_model: str = "text-embedding-3-small"
    embedding_dim: int = 1536

    # Auth (used from Phase 5)
    jwt_secret: str = "change-me"
    jwt_expire_minutes: int = 60 * 12

    # Where uploaded documents are stored
    upload_dir: str = "storage/uploads"

    # Comma-separated list of allowed frontend origins
    cors_origins: str = Field(default="http://localhost:5173")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

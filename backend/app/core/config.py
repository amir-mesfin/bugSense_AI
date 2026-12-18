"""Application configuration loaded from environment variables."""

from __future__ import annotations

from pathlib import Path
from typing import Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


PROJECT_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_ARTIFACTS_DIR = PROJECT_ROOT / "ml" / "artifacts"
DEFAULT_DB_PATH = PROJECT_ROOT / "backend" / "bugsense.db"


class Settings(BaseSettings):
    app_name: str = "BugSense AI"
    database_url: str = f"sqlite:///{DEFAULT_DB_PATH}"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    cors_origin_regex: Optional[str] = None
    ml_artifacts_dir: Path = DEFAULT_ARTIFACTS_DIR
    seed_on_startup: bool = True

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()

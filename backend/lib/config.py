"""Environment-based configuration for the OfferGuard AI backend.

MongoDB (MONGO_URL), Gemini (GEMINI_API_KEY), and signing secrets (SECRET_KEY) are
all optional during local development. Secret values are masked in __repr__ so they
are never accidentally logged.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    app_env: str
    mongo_url: str | None = field(repr=False)
    db_name: str
    cors_origins: list[str]
    app_tz: str
    demo_seed_enabled: bool = True
    gemini_api_key: str | None = field(default=None, repr=False)
    gemini_model: str = "gemini-2.5-flash"
    secret_key: str | None = field(default=None, repr=False)

    @property
    def mongodb_enabled(self) -> bool:
        return bool(self.mongo_url)

    @property
    def gemini_enabled(self) -> bool:
        return bool(self.gemini_api_key)

    @property
    def auth_signing_enabled(self) -> bool:
        return bool(self.secret_key)


def _optional_env(name: str) -> str | None:
    val = os.environ.get(name, "").strip()
    return val or None


def get_settings() -> Settings:
    """Load settings from environment variables without requiring secrets at import time."""
    raw_origins = os.environ.get(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173",
    )
    origins = [o.strip().rstrip("/") for o in raw_origins.split(",") if o.strip() and o.strip() != "*"]
    if not origins:
        origins = [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]

    app_env = os.environ.get("APP_ENV", "development").strip() or "development"
    raw_seed = os.environ.get("DEMO_SEED_ENABLED", "").strip().lower()
    if raw_seed in ("1", "true", "yes", "on"):
        demo_seed_enabled = True
    elif raw_seed in ("0", "false", "no", "off"):
        demo_seed_enabled = False
    else:
        demo_seed_enabled = app_env.lower() in ("development", "dev", "local")

    return Settings(
        app_env=app_env,
        mongo_url=_optional_env("MONGO_URL"),
        db_name=os.environ.get("DB_NAME", "offerguard").strip() or "offerguard",
        cors_origins=origins,
        app_tz=os.environ.get("APP_TZ", "UTC").strip() or "UTC",
        demo_seed_enabled=demo_seed_enabled,
        gemini_api_key=_optional_env("GEMINI_API_KEY"),
        gemini_model=os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
        secret_key=_optional_env("SECRET_KEY"),
    )

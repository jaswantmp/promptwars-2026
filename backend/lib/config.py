"""Environment-based configuration for the OfferGuard AI backend.

MongoDB (MONGO_URL), Gemini (GEMINI_API_KEY), and signing secrets (SECRET_KEY) are
optional during local development. Production (APP_ENV=production) requires SECRET_KEY.
"""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

_EPHEMERAL_DEV_SECRET = secrets.token_urlsafe(32)


def _parse_bool(raw: str, default: bool) -> bool:
    v = raw.strip().lower()
    if v in ("1", "true", "yes", "on"):
        return True
    if v in ("0", "false", "no", "off"):
        return False
    return default


def _optional_env(name: str) -> str | None:
    val = os.environ.get(name, "").strip()
    return val or None


@dataclass(frozen=True)
class Settings:
    app_env: str
    mongo_url: str | None = field(repr=False)
    db_name: str
    cors_origins: list[str]
    app_tz: str
    demo_seed_enabled: bool = True
    demo_mode_enabled: bool = True
    session_ttl_hours: int = 12
    max_request_bytes: int = 1_048_576
    gemini_api_key: str | None = field(default=None, repr=False)
    gemini_model: str = "gemini-2.5-flash"
    secret_key: str | None = field(default=None, repr=False)
    provisioned_hr_email: str | None = None
    provisioned_hr_password: str | None = field(default=None, repr=False)
    provisioned_hr_company: str = "NovaTech Solutions"
    provisioned_reviewer_email: str | None = None
    provisioned_reviewer_password: str | None = field(default=None, repr=False)

    @property
    def is_production(self) -> bool:
        return self.app_env.lower() == "production"

    @property
    def mongodb_enabled(self) -> bool:
        return bool(self.mongo_url)

    @property
    def gemini_enabled(self) -> bool:
        return bool(self.gemini_api_key)

    @property
    def auth_signing_enabled(self) -> bool:
        return bool(self.secret_key)

    @property
    def effective_secret_key(self) -> str:
        if self.secret_key:
            return self.secret_key
        if self.is_production:
            raise RuntimeError("SECRET_KEY is required when APP_ENV=production.")
        return _EPHEMERAL_DEV_SECRET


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
    is_dev = app_env.lower() in ("development", "dev", "local", "test")

    demo_seed_enabled = _parse_bool(os.environ.get("DEMO_SEED_ENABLED", ""), default=is_dev)
    demo_mode_enabled = _parse_bool(os.environ.get("DEMO_MODE_ENABLED", ""), default=is_dev)

    return Settings(
        app_env=app_env,
        mongo_url=_optional_env("MONGO_URL"),
        db_name=os.environ.get("DB_NAME", "offerguard").strip() or "offerguard",
        cors_origins=origins,
        app_tz=os.environ.get("APP_TZ", "UTC").strip() or "UTC",
        demo_seed_enabled=demo_seed_enabled,
        demo_mode_enabled=demo_mode_enabled,
        session_ttl_hours=max(1, int(os.environ.get("SESSION_TTL_HOURS", "12"))),
        max_request_bytes=max(16_384, int(os.environ.get("MAX_REQUEST_BYTES", "1048576"))),
        gemini_api_key=_optional_env("GEMINI_API_KEY"),
        gemini_model=os.environ.get("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash",
        secret_key=_optional_env("SECRET_KEY"),
        provisioned_hr_email=_optional_env("PROVISIONED_HR_EMAIL"),
        provisioned_hr_password=_optional_env("PROVISIONED_HR_PASSWORD"),
        provisioned_hr_company=os.environ.get("PROVISIONED_HR_COMPANY", "NovaTech Solutions").strip() or "NovaTech Solutions",
        provisioned_reviewer_email=_optional_env("PROVISIONED_REVIEWER_EMAIL"),
        provisioned_reviewer_password=_optional_env("PROVISIONED_REVIEWER_PASSWORD"),
    )

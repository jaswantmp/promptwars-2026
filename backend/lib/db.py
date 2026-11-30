"""MongoDB handle and graceful health/index helpers.

Does not crash on import if MONGO_URL is unset; allows in-memory/test repository fallback
while reporting database connectivity accurately through /api/health.
"""

from __future__ import annotations

import logging
from typing import Literal

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING, IndexModel

from lib.config import get_settings

logger = logging.getLogger(__name__)

DbHealthStatus = Literal["connected", "unconfigured", "unavailable"]

INDEXES: dict[str, list[IndexModel]] = {
    "offers": [
        IndexModel([("namespace", ASCENDING), ("updatedAt", DESCENDING)], name="offers_ns_updated"),
    ],
    "grants": [
        IndexModel([("namespace", ASCENDING), ("createdAt", DESCENDING)], name="grants_ns_created"),
    ],
    "reports": [
        IndexModel([("namespace", ASCENDING), ("updatedAt", DESCENDING)], name="reports_ns_updated"),
    ],
    "blacklist": [
        IndexModel([("namespace", ASCENDING), ("reviewedAt", DESCENDING)], name="blacklist_ns_reviewed"),
    ],
    "audit_events": [
        IndexModel([("namespace", ASCENDING), ("at", DESCENDING)], name="audit_ns_at"),
    ],
    "users": [IndexModel([("email", ASCENDING)], name="users_email_unique", unique=True)],
    "sessions": [IndexModel([("id", ASCENDING)], name="sessions_id_unique", unique=True)],
}


class DatabaseManager:
    """Manages an optional AsyncIOMotorClient lifecycle."""

    def __init__(self, mongo_url: str | None, db_name: str) -> None:
        self.mongo_url = mongo_url
        self.db_name = db_name
        self.client: AsyncIOMotorClient | None = (
            AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=2000) if mongo_url else None
        )

    @property
    def db(self) -> AsyncIOMotorDatabase | None:
        if self.client is None:
            return None
        return self.client[self.db_name]

    async def ping(self) -> tuple[DbHealthStatus, str | None]:
        if self.client is None:
            return "unconfigured", "MONGO_URL is not configured; using in-memory repository."
        try:
            await self.client.admin.command("ping")
            return "connected", None
        except Exception as exc:
            logger.warning("MongoDB ping failed: %s", exc)
            return "unavailable", "MongoDB is unreachable; see server logs."

    async def ensure_indexes(self) -> None:
        if self.db is None:
            return
        for collection, models in INDEXES.items():
            for model in models:
                try:
                    await self.db[collection].create_indexes([model])
                except Exception as exc:
                    logger.error("ensure_indexes(%s.%s): %s", collection, model.document.get("name"), exc)

    def close(self) -> None:
        if self.client is not None:
            self.client.close()


_settings = get_settings()
db_manager = DatabaseManager(_settings.mongo_url, _settings.db_name)
client = db_manager.client
db = db_manager.db
ensure_indexes = db_manager.ensure_indexes

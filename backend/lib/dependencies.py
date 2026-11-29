"""FastAPI dependencies for repository and database health access."""

from __future__ import annotations

from fastapi import Request

from lib.db import DatabaseManager, db_manager
from lib.repository import OfferGuardRepository


def get_db_manager(request: Request) -> DatabaseManager:
    return getattr(request.app.state, "db_manager", db_manager)


def get_repo(request: Request) -> OfferGuardRepository:
    return request.app.state.repo

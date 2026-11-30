"""Health check endpoint reporting API and database connectivity separately."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from lib.config import get_settings
from lib.db import DatabaseManager
from lib.dependencies import get_db_manager, get_repo
from lib.repository import OfferGuardRepository
from models.schemas import HealthResponse

router = APIRouter(tags=["Health"])


@router.get(
    "/api/health",
    response_model=HealthResponse,
    summary="Check API and database health",
    description="Reports API readiness and MongoDB connectivity separately.",
)
async def health_check(
    db_mgr: DatabaseManager = Depends(get_db_manager),
    repo: OfferGuardRepository = Depends(get_repo),
) -> HealthResponse:
    db_status, detail = await db_mgr.ping()
    settings = get_settings()
    overall = "ok" if db_status in ("connected", "unconfigured") else "degraded"
    return HealthResponse(
        status=overall,
        api="ok",
        database=db_status,
        databaseDetail=detail,
        storageMode="mongodb" if repo.mode == "mongodb" else "memory",
        gemini="configured" if settings.gemini_enabled else "unconfigured",
        demoEnabled=settings.demo_mode_enabled,
        authBoundary="server-session+csrf (demo-mode-isolated)" if settings.demo_mode_enabled else "server-session+csrf",
    )

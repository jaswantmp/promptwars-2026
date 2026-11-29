"""Append-only audit timeline endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from lib.dependencies import get_repo
from lib.repository import OfferGuardRepository
from models.schemas import AuditEventResponse

router = APIRouter(prefix="/api/v1/activity", tags=["Activity"])


@router.get("", response_model=list[AuditEventResponse], summary="List append-only audit events")
async def list_activity(repo: OfferGuardRepository = Depends(get_repo)) -> list[AuditEventResponse]:
    return await repo.list_audit_events()

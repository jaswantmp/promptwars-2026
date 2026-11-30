"""Append-only audit timeline endpoint scoped by namespace & ownership."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from lib.auth import ActorContext, get_actor_context
from lib.dependencies import get_repo
from lib.repository import OfferGuardRepository
from models.schemas import AuditEventResponse

router = APIRouter(prefix="/api/v1/activity", tags=["Activity"])


@router.get("", response_model=list[AuditEventResponse], summary="List append-only audit events")
async def list_activity(
    actor: ActorContext = Depends(get_actor_context),
    repo: OfferGuardRepository = Depends(get_repo),
) -> list[AuditEventResponse]:
    events = await repo.list_audit_events(namespace=actor.namespace)
    if actor.mode == "registered" and actor.role != "Reviewer":
        return [e for e in events if e.ownerId == actor.user_id]
    return events

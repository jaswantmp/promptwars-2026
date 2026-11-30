"""Consent-gated compensation sharing endpoints."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status

from lib.analyzer import compute_grant_status, utc_now_iso
from lib.auth import ActorContext, get_actor_context
from lib.dependencies import get_repo
from lib.repository import OfferGuardRepository, make_audit_event
from models.schemas import (
    ShareGrantCreate,
    ShareGrantPreviewResponse,
    ShareGrantResponse,
)

router = APIRouter(prefix="/api/v1/sharing", tags=["Compensation Sharing"])


@router.post(
    "/grants",
    response_model=ShareGrantResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a consent-gated compensation sharing grant",
)
async def create_grant(
    payload: ShareGrantCreate,
    actor: ActorContext = Depends(get_actor_context),
    repo: OfferGuardRepository = Depends(get_repo),
) -> ShareGrantResponse:
    offer = await repo.get_offer(payload.offerRecordId)
    if offer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Offer '{payload.offerRecordId}' not found.",
        )

    unconfirmed: list[str] = []
    for name in payload.fields:
        if name in ("fixedPay", "variablePay"):
            ctc_decision = offer.fieldDecisions.get("ctc")
            if offer.issuerStatus != "Confirmed" or ctc_decision is None or ctc_decision.status != "Confirmed":
                unconfirmed.append(name)
        else:
            decision = offer.fieldDecisions.get(name)
            if decision is None or decision.status != "Confirmed":
                unconfirmed.append(name)
    if unconfirmed:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Only issuer-confirmed fields can be shared. Not confirmed: {', '.join(unconfirmed)}.",
        )

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(days=payload.expiresInDays)
    grant = ShareGrantResponse(
        id=f"GR-{secrets.token_urlsafe(16)}",
        offerRecordId=offer.id,
        fields=payload.fields,
        recipient=payload.recipient.strip(),
        purpose=payload.purpose.strip(),
        createdAt=now.isoformat(),
        expiresAt=expires_at.isoformat(),
        revokedAt=None,
        status="Active",
    )
    saved = await repo.save_grant(grant)
    await repo.append_audit_event(
        make_audit_event(
            actor=actor.role,
            action="Consent granted",
            related_record=saved.id,
            description=f"Shared {', '.join(saved.fields)} from {offer.id} with {saved.recipient}.",
        )
    )
    return saved


@router.get("/grants", response_model=list[ShareGrantResponse], summary="List consent grants")
async def list_grants(repo: OfferGuardRepository = Depends(get_repo)) -> list[ShareGrantResponse]:
    return await repo.list_grants()


@router.get(
    "/grants/{grant_id}/preview",
    response_model=ShareGrantPreviewResponse,
    summary="Preview recipient-scoped fields for an active grant",
)
async def preview_grant(grant_id: str, repo: OfferGuardRepository = Depends(get_repo)) -> ShareGrantPreviewResponse:
    grant = await repo.get_grant(grant_id)
    if grant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Grant '{grant_id}' not found.")

    grant_status = compute_grant_status(grant)
    if grant_status != "Active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Consent grant '{grant_id}' is {grant_status}; recipient access is denied.",
        )

    offer = await repo.get_offer(grant.offerRecordId)
    if offer is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Linked offer '{grant.offerRecordId}' not found.",
        )

    # Strictly filter to only the fields authorized by this grant.
    allowed: dict[str, str | float] = {}
    for field_name in grant.fields:
        allowed[field_name] = getattr(offer.fields, field_name)

    return ShareGrantPreviewResponse(
        grantId=grant.id,
        recipient=grant.recipient,
        purpose=grant.purpose,
        status=grant_status,
        expiresAt=grant.expiresAt,
        issuerStatus=offer.issuerStatus,
        sharedFields=allowed,
    )


@router.post(
    "/grants/{grant_id}/revoke",
    response_model=ShareGrantResponse,
    summary="Revoke an active consent grant",
)
async def revoke_grant(
    grant_id: str,
    actor: ActorContext = Depends(get_actor_context),
    repo: OfferGuardRepository = Depends(get_repo),
) -> ShareGrantResponse:
    grant = await repo.get_grant(grant_id)
    if grant is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Grant '{grant_id}' not found.")
    if grant.revokedAt:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Grant '{grant_id}' is already revoked.")

    updated = grant.model_copy(update={"revokedAt": utc_now_iso(), "status": "Revoked"})
    saved = await repo.save_grant(updated)
    await repo.append_audit_event(
        make_audit_event(
            actor=actor.role,
            action="Access revoked",
            related_record=saved.id,
            description=f"Access for {saved.recipient} revoked.",
        )
    )
    return saved

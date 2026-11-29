"""Offer records REST endpoints."""

from __future__ import annotations

from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, status

from lib.analyzer import analyze_offer, normalise_domain, utc_now_iso
from lib.auth import ActorContext, get_actor_context
from lib.dependencies import get_repo
from lib.repository import OfferGuardRepository, make_audit_event
from models.schemas import OfferCreate, OfferResponse, OfferUpdate

router = APIRouter(prefix="/api/v1/offers", tags=["Offers"])


@router.get("", response_model=list[OfferResponse], summary="List offer records")
async def list_offers(repo: OfferGuardRepository = Depends(get_repo)) -> list[OfferResponse]:
    return await repo.list_offers()


@router.get("/{offer_id}", response_model=OfferResponse, summary="Get a single offer record")
async def get_offer(offer_id: str, repo: OfferGuardRepository = Depends(get_repo)) -> OfferResponse:
    offer = await repo.get_offer(offer_id)
    if offer is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Offer '{offer_id}' not found.")
    return offer


@router.post(
    "",
    response_model=OfferResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create and deterministically analyze a new offer record",
)
async def create_offer(
    payload: OfferCreate,
    actor: ActorContext = Depends(get_actor_context),
    repo: OfferGuardRepository = Depends(get_repo),
) -> OfferResponse:
    existing = await repo.list_offers()
    blacklist = await repo.list_blacklist()
    now = utc_now_iso()
    record_id = f"REC-{uuid4().hex[:6].upper()}"

    content_hash, findings, comparisons, ai_risk = analyze_offer(
        document_text=payload.documentText,
        email_text=payload.emailText,
        sender_email=payload.senderEmail,
        fields=payload.fields,
        existing_offers=existing,
        blacklist=blacklist,
    )

    offer = OfferResponse(
        id=record_id,
        label=payload.label,
        fileName=payload.fileName,
        fileType=payload.fileType,
        fileSize=payload.fileSize,
        uploadedAt=now,
        updatedAt=now,
        uploadedBy=actor.role,
        senderEmail=payload.senderEmail,
        contentHash=content_hash,
        companyDomain=normalise_domain(payload.fields.senderDomain),
        fields=payload.fields,
        aiRisk=ai_risk,
        issuerStatus="Unverified",
        findings=findings,
        comparisons=comparisons,
        fieldDecisions={},
        confirmation=None,
        verificationHistory=[],
        demoNote=None,
    )
    saved = await repo.save_offer(offer)
    await repo.append_audit_event(
        make_audit_event(
            actor=actor.role,
            action="Offer uploaded",
            related_record=saved.id,
            description=f"Offer {saved.fields.offerId} ({saved.fileName}) uploaded and analyzed (AI risk: {saved.aiRisk}; Issuer: {saved.issuerStatus}).",
        )
    )
    return saved


@router.patch("/{offer_id}", response_model=OfferResponse, summary="Update offer metadata")
async def update_offer(
    offer_id: str,
    payload: OfferUpdate,
    actor: ActorContext = Depends(get_actor_context),
    repo: OfferGuardRepository = Depends(get_repo),
) -> OfferResponse:
    offer = await repo.get_offer(offer_id)
    if offer is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Offer '{offer_id}' not found.")

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return offer

    updates["updatedAt"] = utc_now_iso()
    updated = offer.model_copy(update=updates)
    saved = await repo.save_offer(updated)
    await repo.append_audit_event(
        make_audit_event(
            actor=actor.role,
            action="Offer updated",
            related_record=saved.id,
            description=f"Updated metadata fields: {', '.join(k for k in updates if k != 'updatedAt')}.",
        )
    )
    return saved

"""Offer analysis and simulated issuer verification endpoints with namespace isolation."""

from __future__ import annotations

import asyncio
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, status

from lib.analyzer import (
    VERIFIABLE_FIELDS,
    analyze_offer,
    assess_risk,
    build_confirmation,
    field_value_str,
    normalise_domain,
    utc_now_iso,
)
from lib.auth import ActorContext, get_actor_context, require_issuer
from lib.config import get_settings
from lib.dependencies import get_repo
from lib.gemini import run_gemini_advisory_analysis
from lib.ratelimit import rate_limit
from lib.repository import OfferGuardRepository, make_audit_event
from models.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    FieldDecision,
    OfferResponse,
    VerificationDecisionRequest,
    VerificationEvent,
    VerificationResponse,
)

router = APIRouter(prefix="/api/v1/verification", tags=["Verification & Analysis"])


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    dependencies=[Depends(rate_limit("verification_analyze", limit=20, window_seconds=60))],
    summary="Analyze an offer document deterministically",
    description="Evaluates fee clauses, salary arithmetic, prompt-injection attempts, SHA-256 duplicates, and confirmed-record mismatches. Never changes issuerStatus.",
)
async def analyze_document_endpoint(
    payload: AnalyzeRequest,
    actor: ActorContext = Depends(get_actor_context),
    repo: OfferGuardRepository = Depends(get_repo),
) -> AnalyzeResponse:
    existing = await repo.list_offers(namespace=actor.namespace)
    blacklist = await repo.list_blacklist(namespace=actor.namespace)
    now = utc_now_iso()

    target: OfferResponse | None = None
    if payload.offerId:
        target = await repo.get_offer(payload.offerId)
        if target is None or target.namespace != actor.namespace:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Offer '{payload.offerId}' not found.")
        if actor.mode == "registered" and target.ownerId != actor.user_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to re-analyze this offer.")

    content_hash, findings, comparisons, ai_risk = analyze_offer(
        document_text=payload.documentText,
        email_text=payload.emailText,
        sender_email=payload.senderEmail,
        fields=payload.fields,
        existing_offers=existing,
        blacklist=blacklist,
        exclude_offer_id=target.id if target else None,
    )

    settings = get_settings()
    analysis_method = "deterministic-only"
    gemini_model: str | None = None
    fallback_reason: str | None = None

    if settings.gemini_enabled:
        gem = await asyncio.to_thread(
            run_gemini_advisory_analysis,
            document_text=payload.documentText,
            email_text=payload.emailText,
            sender_email=payload.senderEmail,
            fields=payload.fields,
        )
        if gem.used:
            analysis_method = "gemini+deterministic"
            gemini_model = gem.model
            if gem.findings:
                findings = [f for f in findings if f.id != "FND-OK-1"] + gem.findings
                ai_risk = assess_risk(findings)
            elif gem.risk_level and ai_risk == "Low":
                ai_risk = gem.risk_level
        else:
            analysis_method = "deterministic-fallback"
            gemini_model = gem.model
            fallback_reason = gem.fallback_reason

    if target is not None:
        updated = target.model_copy(
            update={
                "updatedAt": now,
                "contentHash": content_hash,
                "findings": findings,
                "comparisons": comparisons,
                "aiRisk": ai_risk,
            }
        )
        saved = await repo.save_offer(updated)
    else:
        record_id = f"REC-{uuid4().hex[:6].upper()}"
        offer = OfferResponse(
            id=record_id,
            namespace=actor.namespace,
            ownerId=actor.user_id,
            label=payload.label,
            fileName=payload.fileName,
            fileType="application/pdf",
            fileSize=len(payload.documentText.encode("utf-8")),
            uploadedAt=now,
            updatedAt=now,
            uploadedBy=actor.actor_id,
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
            actor=actor.actor_id,
            action="Analysis completed",
            related_record=saved.id,
            description=f"Analysis ({analysis_method}) completed for {saved.fields.offerId}: AI risk {saved.aiRisk}, Issuer {saved.issuerStatus}.",
            namespace=actor.namespace,
            owner_id=actor.user_id,
        )
    )
    return AnalyzeResponse(
        offer=saved,
        analysisMethod=analysis_method,  # type: ignore[arg-type]
        geminiModel=gemini_model,
        fallbackReason=fallback_reason,
    )


@router.get("/{offer_id}", response_model=VerificationResponse, summary="Get issuer verification status for an offer")
async def get_verification(
    offer_id: str,
    actor: ActorContext = Depends(get_actor_context),
    repo: OfferGuardRepository = Depends(get_repo),
) -> VerificationResponse:
    offer = await repo.get_offer(offer_id)
    if offer is None or offer.namespace != actor.namespace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Offer '{offer_id}' not found.")
    if actor.mode == "registered" and actor.role == "Candidate" and offer.ownerId != actor.user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to view this verification.")
    return VerificationResponse(
        offerId=offer.id,
        issuerStatus=offer.issuerStatus,
        aiRisk=offer.aiRisk,
        fieldDecisions=offer.fieldDecisions,
        confirmation=offer.confirmation,
        verificationHistory=offer.verificationHistory,
    )


@router.post("/{offer_id}/request", response_model=VerificationResponse, summary="Request issuer verification")
async def request_verification(
    offer_id: str,
    actor: ActorContext = Depends(get_actor_context),
    repo: OfferGuardRepository = Depends(get_repo),
) -> VerificationResponse:
    offer = await repo.get_offer(offer_id)
    if offer is None or offer.namespace != actor.namespace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Offer '{offer_id}' not found.")
    if actor.mode == "registered" and offer.ownerId != actor.user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the offer owner can request verification.")
    if offer.issuerStatus != "Unverified":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot request verification when issuerStatus is '{offer.issuerStatus}'.",
        )

    now = utc_now_iso()
    event = VerificationEvent(
        id=f"{offer.id}-V{len(offer.verificationHistory) + 1}",
        at=now,
        action="Verification requested",
        actor=actor.actor_id,
        detail=f"Verification request sent to {offer.fields.company} HR desk (simulated issuer).",
    )
    updated = offer.model_copy(
        update={
            "issuerStatus": "Pending",
            "updatedAt": now,
            "verificationHistory": [*offer.verificationHistory, event],
        }
    )
    saved = await repo.save_offer(updated)
    await repo.append_audit_event(
        make_audit_event(
            actor=actor.actor_id,
            action="Verification requested",
            related_record=saved.id,
            description=f"Issuer verification requested for {saved.fields.offerId}.",
            namespace=actor.namespace,
            owner_id=actor.user_id,
        )
    )
    return VerificationResponse(
        offerId=saved.id,
        issuerStatus=saved.issuerStatus,
        aiRisk=saved.aiRisk,
        fieldDecisions=saved.fieldDecisions,
        confirmation=saved.confirmation,
        verificationHistory=saved.verificationHistory,
    )


@router.post(
    "/{offer_id}/decide",
    response_model=VerificationResponse,
    summary="Confirm or dispute an offer field as Company / HR",
)
async def decide_verification_field(
    offer_id: str,
    payload: VerificationDecisionRequest,
    actor: ActorContext = Depends(require_issuer),
    repo: OfferGuardRepository = Depends(get_repo),
) -> VerificationResponse:
    offer = await repo.get_offer(offer_id)
    if offer is None or offer.namespace != actor.namespace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Offer '{offer_id}' not found.")
    if actor.mode == "registered" and actor.company:
        if offer.fields.company.strip().lower() != actor.company.strip().lower():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Company / HR accounts may only verify offers for their own company.",
            )
    if offer.issuerStatus not in ("Pending", "Unverified"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot modify field decisions when issuerStatus is '{offer.issuerStatus}'.",
        )

    now = utc_now_iso()
    issuer_name = f"{offer.fields.company} HR desk ({'verified' if actor.mode == 'registered' else 'simulated'} issuer)"
    decisions = dict(offer.fieldDecisions)
    decisions[payload.field] = FieldDecision(
        status=payload.decision,
        reason=payload.reason,
        at=now,
        by=issuer_name,
    )
    confirmation = build_confirmation(offer.fields, decisions, now)
    detail = (
        f"{payload.field} confirmed as '{field_value_str(offer.fields, payload.field)}'."
        if payload.decision == "Confirmed"
        else f"{payload.field} disputed: {payload.reason or 'no reason given'}."
    )
    history = [
        *offer.verificationHistory,
        VerificationEvent(
            id=f"{offer.id}-V{len(offer.verificationHistory) + 1}",
            at=now,
            action="Field confirmed" if payload.decision == "Confirmed" else "Field disputed",
            actor=issuer_name,
            detail=detail,
        ),
    ]

    next_status = "Pending"
    if payload.finalise:
        if any(k not in decisions for k in VERIFIABLE_FIELDS):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="All verifiable fields must be decided before finalising issuer review.",
            )
        has_disputed = any(decisions[k].status == "Disputed" for k in VERIFIABLE_FIELDS)
        next_status = "Disputed" if has_disputed else "Confirmed"
        history.append(
            VerificationEvent(
                id=f"{offer.id}-V{len(history) + 1}",
                at=now,
                action="Review finalised",
                actor=issuer_name,
                detail=f"Issuer status set to {next_status}.",
            )
        )

    updated = offer.model_copy(
        update={
            "issuerStatus": next_status,
            "fieldDecisions": decisions,
            "confirmation": confirmation,
            "verificationHistory": history,
            "updatedAt": now,
        }
    )
    saved = await repo.save_offer(updated)
    await repo.append_audit_event(
        make_audit_event(
            actor=actor.actor_id,
            action="Issuer field confirmed" if payload.decision == "Confirmed" else "Issuer field disputed",
            related_record=saved.id,
            description=detail,
            namespace=actor.namespace,
            owner_id=saved.ownerId,
        )
    )
    return VerificationResponse(
        offerId=saved.id,
        issuerStatus=saved.issuerStatus,
        aiRisk=saved.aiRisk,
        fieldDecisions=saved.fieldDecisions,
        confirmation=saved.confirmation,
        verificationHistory=saved.verificationHistory,
    )

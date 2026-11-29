"""Fraud report intake and retrieval endpoints."""

from __future__ import annotations

from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, status

from lib.analyzer import extract_report_entities, utc_now_iso
from lib.auth import ActorContext, get_actor_context
from lib.dependencies import get_repo
from lib.repository import OfferGuardRepository, make_audit_event
from models.schemas import FraudReportCreate, FraudReportResponse, RightOfReply

router = APIRouter(prefix="/api/v1/reports", tags=["Fraud Reports"])


@router.post(
    "",
    response_model=FraudReportResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a synthetic fraud report (always starts in 'Reported' status)",
)
async def create_report(
    payload: FraudReportCreate,
    actor: ActorContext = Depends(get_actor_context),
    repo: OfferGuardRepository = Depends(get_repo),
) -> FraudReportResponse:
    now = utc_now_iso()
    report_id = f"RPT-{uuid4().hex[:6].upper()}"
    entities = extract_report_entities(
        offer_id=payload.offerId,
        domain=payload.domain,
        phone=payload.phone,
        payment_id=payload.paymentId,
        description=payload.description,
    )

    report = FraudReportResponse(
        id=report_id,
        offerId=payload.offerId.strip(),
        linkedRecordId=payload.linkedRecordId.strip(),
        domain=payload.domain.strip(),
        phone=payload.phone.strip(),
        paymentId=payload.paymentId.strip(),
        description=payload.description.strip(),
        evidenceFiles=payload.evidenceFiles,
        entities=entities,
        status="Reported",
        createdAt=now,
        updatedAt=now,
        reporterRole=actor.role,
        history=[],
        rightOfReply=RightOfReply(),
        appeals=[],
        reviewerApproval=False,
    )
    saved = await repo.save_report(report)
    await repo.append_audit_event(
        make_audit_event(
            actor=actor.role,
            action="Fraud report submitted",
            related_record=saved.id,
            description=f"Report {saved.id} submitted with {len(saved.entities)} extracted entity/entities; status Reported.",
        )
    )
    return saved


@router.get("", response_model=list[FraudReportResponse], summary="List fraud reports")
async def list_reports(repo: OfferGuardRepository = Depends(get_repo)) -> list[FraudReportResponse]:
    return await repo.list_reports()


@router.get("/{report_id}", response_model=FraudReportResponse, summary="Get a fraud report by ID")
async def get_report(report_id: str, repo: OfferGuardRepository = Depends(get_repo)) -> FraudReportResponse:
    report = await repo.get_report(report_id)
    if report is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Report '{report_id}' not found.")
    return report

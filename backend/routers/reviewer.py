"""Reviewer triage console and blacklist publication endpoints."""

from __future__ import annotations

from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, status

from lib.analyzer import can_confirm_fraud, link_reports, utc_now_iso
from lib.auth import ActorContext, require_reviewer
from lib.dependencies import get_repo
from lib.repository import OfferGuardRepository, make_audit_event
from models.schemas import (
    AppealRecord,
    BlacklistEntryResponse,
    FraudReportResponse,
    ReviewEntry,
    ReviewerDecisionRequest,
    ReviewerQueueResponse,
    RightOfReply,
)

router = APIRouter(prefix="/api/v1/reviewer", tags=["Reviewer Console"])


@router.get("/queue", response_model=ReviewerQueueResponse, summary="Get reviewer queue and blacklist")
async def get_reviewer_queue(
    actor: ActorContext = Depends(require_reviewer),
    repo: OfferGuardRepository = Depends(get_repo),
) -> ReviewerQueueResponse:
    reports = await repo.list_reports(namespace=actor.namespace)
    blacklist = await repo.list_blacklist(namespace=actor.namespace)
    return ReviewerQueueResponse(reports=reports, blacklist=blacklist)


@router.post(
    "/{report_id}/decision",
    response_model=FraudReportResponse,
    summary="Record a reviewer triage action or final confirmation",
)
async def decide_report(
    report_id: str,
    payload: ReviewerDecisionRequest,
    actor: ActorContext = Depends(require_reviewer),
    repo: OfferGuardRepository = Depends(get_repo),
) -> FraudReportResponse:
    report = await repo.get_report(report_id)
    if report is None or report.namespace != actor.namespace:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Report '{report_id}' not found.")

    now = utc_now_iso()
    note = payload.note.strip()
    next_report = report.model_copy(update={"updatedAt": now})
    action_label = ""

    if payload.action == "start-review":
        if report.status != "Reported":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only 'Reported' cases can start review.")
        next_report.status = "Under review"
        action_label = "Moved Reported -> Under review"

    elif payload.action == "add-note":
        if not note:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A non-empty note is required.")
        action_label = "Reviewer note added"

    elif payload.action == "request-reply":
        if report.rightOfReply.status != "Not requested":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Right of reply already requested.")
        next_report.rightOfReply = RightOfReply(status="Requested", response=None, at=now)
        action_label = "Right of reply requested (simulated)"

    elif payload.action == "record-reply":
        if not note or report.rightOfReply.status == "Not requested":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Right of reply must be requested first and response note must be non-empty.",
            )
        next_report.rightOfReply = RightOfReply(status="Response recorded", response=note, at=now)
        action_label = "Right-of-reply response recorded (simulated)"

    elif payload.action == "dismiss":
        if report.status != "Under review":
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only 'Under review' cases can be dismissed.")
        next_report.status = "Dismissed"
        action_label = "Moved Under review -> Dismissed"

    elif payload.action == "confirm":
        all_reports = await repo.list_reports(namespace=actor.namespace)
        ok, reasons = can_confirm_fraud(report, all_reports, payload.approved)
        if not ok:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=" ".join(reasons))
        next_report.status = "Confirmed fraud"
        next_report.reviewerApproval = True
        action_label = "Moved Under review -> Confirmed fraud (reviewer approved)"

        if payload.addToBlacklist:
            existing_bl = await repo.list_blacklist(namespace=actor.namespace)
            known = {(e.type, e.normalised) for b in existing_bl for e in b.entities}
            new_entities = [
                e
                for e in report.entities
                if e.type in ("Domain", "Phone", "UPI / payment ID") and (e.type, e.normalised) not in known
            ]
            if new_entities:
                links = link_reports(report, all_reports)
                entry = BlacklistEntryResponse(
                    id=f"BL-{uuid4().hex[:6].upper()}",
                    namespace=actor.namespace,
                    entities=new_entities,
                    caseIds=[report.id, *links],
                    evidence=note or f"Reviewed case {report.id} with corroborating evidence.",
                    status="Reviewed — confirmed fraud",
                    reviewedAt=now,
                    reviewer=actor.actor_id,
                )
                await repo.save_blacklist_entry(entry)
                await repo.append_audit_event(
                    make_audit_event(
                        actor=actor.actor_id,
                        action="Blacklist entry added",
                        related_record=entry.id,
                        description=f"Published {len(new_entities)} entity/entities from {report.id}.",
                        namespace=actor.namespace,
                        owner_id=report.ownerId,
                    )
                )

    elif payload.action in ("record-appeal", "record-correction"):
        if not note:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Appeal/correction text is required.")
        kind = "Appeal" if payload.action == "record-appeal" else "Correction"
        next_report.appeals = [
            *report.appeals,
            AppealRecord(
                id=f"{report.id}-A{len(report.appeals) + 1}",
                at=now,
                by="Named party (simulated)" if kind == "Appeal" else "Reporter (simulated)",
                kind=kind,
                text=note,
            ),
        ]
        action_label = f"{kind} recorded (simulated)"

    next_report.history = [
        *report.history,
        ReviewEntry(
            id=f"{report.id}-H{len(report.history) + 1}",
            at=now,
            actor=actor.actor_id,
            action=action_label,
            note=note,
        ),
    ]

    saved = await repo.save_report(next_report)
    await repo.append_audit_event(
        make_audit_event(
            actor=actor.actor_id,
            action="Reviewer action recorded",
            related_record=saved.id,
            description=f"{action_label}{f' — {note}' if note else ''}",
            namespace=actor.namespace,
            owner_id=saved.ownerId,
        )
    )
    return saved

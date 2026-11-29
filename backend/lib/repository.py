"""Repository abstraction for OfferGuard AI (InMemoryRepository + MongoRepository)."""

from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

from motor.motor_asyncio import AsyncIOMotorDatabase

from lib.analyzer import (
    analyze_offer,
    build_confirmation,
    compute_grant_status,
    extract_report_entities,
    utc_now_iso,
)
from models.schemas import (
    AuditEventResponse,
    BlacklistEntryResponse,
    ExtractedFields,
    FieldDecision,
    FraudReportResponse,
    OfferResponse,
    RightOfReply,
    ShareGrantResponse,
)


class StorageError(RuntimeError):
    """Raised when persistent storage fails; routes must not silently succeed."""


class OfferGuardRepository(ABC):
    mode: str

    @abstractmethod
    async def list_offers(self) -> list[OfferResponse]: ...

    @abstractmethod
    async def get_offer(self, offer_id: str) -> OfferResponse | None: ...

    @abstractmethod
    async def save_offer(self, offer: OfferResponse) -> OfferResponse: ...

    @abstractmethod
    async def list_grants(self) -> list[ShareGrantResponse]: ...

    @abstractmethod
    async def get_grant(self, grant_id: str) -> ShareGrantResponse | None: ...

    @abstractmethod
    async def save_grant(self, grant: ShareGrantResponse) -> ShareGrantResponse: ...

    @abstractmethod
    async def list_reports(self) -> list[FraudReportResponse]: ...

    @abstractmethod
    async def get_report(self, report_id: str) -> FraudReportResponse | None: ...

    @abstractmethod
    async def save_report(self, report: FraudReportResponse) -> FraudReportResponse: ...

    @abstractmethod
    async def list_blacklist(self) -> list[BlacklistEntryResponse]: ...

    @abstractmethod
    async def save_blacklist_entry(self, entry: BlacklistEntryResponse) -> BlacklistEntryResponse: ...

    @abstractmethod
    async def list_audit_events(self) -> list[AuditEventResponse]: ...

    @abstractmethod
    async def append_audit_event(self, event: AuditEventResponse) -> AuditEventResponse: ...


def build_seed_data() -> tuple[
    list[OfferResponse],
    list[ShareGrantResponse],
    list[FraudReportResponse],
    list[BlacklistEntryResponse],
    list[AuditEventResponse],
]:
    now = datetime.now(timezone.utc)
    t0 = (now - timedelta(days=9)).isoformat()
    t1 = (now - timedelta(days=8)).isoformat()
    t2 = (now - timedelta(days=2)).isoformat()

    bl_entry = BlacklistEntryResponse(
        id="BL-0001",
        entities=[
            {"type": "UPI / payment ID", "value": "bluepebble.hr@okdemo", "normalised": "bluepebble.hr@okdemo"},
            {"type": "Domain", "value": "bluepebble-careers.example", "normalised": "bluepebble-careers.example"},
        ],
        caseIds=["RPT-2001", "RPT-2002"],
        evidence="Reviewed synthetic case RPT-2001 with linked report RPT-2002 and deposit screenshots.",
        status="Reviewed — confirmed fraud",
        reviewedAt=t0,
        reviewer="Demo Reviewer",
    )
    blacklist = [bl_entry]

    genuine_fields = ExtractedFields(
        offerId="NS-DEMO-1042",
        company="Northstar Demo Systems",
        candidate="Aarav Sharma",
        role="Software Engineer",
        fixedPay=800000,
        variablePay=250000,
        ctc=1050000,
        joiningDate="15 July 2026",
        senderDomain="northstar.example",
        location="Bengaluru",
    )
    genuine_doc = (
        "NORTHSTAR DEMO SYSTEMS (synthetic demo company)\n"
        "Offer of Employment — Offer ID: NS-DEMO-1042\n"
        "Dear Aarav Sharma, Fixed pay: INR 8,00,000, Variable pay: INR 2,50,000, Total CTC: INR 10,50,000."
    )
    h1, f1, c1, r1 = analyze_offer(
        document_text=genuine_doc,
        email_text="Please find your offer attached.",
        sender_email="hr@northstar.example",
        fields=genuine_fields,
        existing_offers=[],
        blacklist=blacklist,
    )
    decisions: dict[str, FieldDecision] = {
        k: FieldDecision(status="Confirmed", reason=None, at=t1, by="Northstar Demo Systems HR desk (simulated issuer)")
        for k in ("offerId", "company", "candidate", "role", "ctc")
    }
    confirmed_offer = OfferResponse(
        id="REC-1000",
        label="Confirmed original",
        fileName="NS-DEMO-1042_issuer_original.pdf",
        fileType="application/pdf",
        fileSize=184320,
        uploadedAt=t0,
        updatedAt=t1,
        uploadedBy="Company / HR",
        senderEmail="hr@northstar.example",
        contentHash=h1,
        companyDomain="northstar.example",
        fields=genuine_fields,
        aiRisk=r1,
        issuerStatus="Confirmed",
        findings=f1,
        comparisons=c1,
        fieldDecisions=decisions,
        confirmation=build_confirmation(genuine_fields, decisions, t1),
        verificationHistory=[],
        demoNote="Synthetic demo seed record.",
    )

    grant = ShareGrantResponse(
        id="GR-1001",
        offerRecordId="REC-1000",
        fields=["company", "role", "ctc"],
        recipient="FinTrust Bank Loan Desk",
        purpose="Employment and compensation check",
        createdAt=t2,
        expiresAt=(now + timedelta(days=7)).isoformat(),
        revokedAt=None,
        status="Active",
    )

    rpt1 = FraudReportResponse(
        id="RPT-2001",
        offerId="BP-2207",
        linkedRecordId="",
        domain="bluepebble-careers.example",
        phone="+91 90000 11122",
        paymentId="bluepebble.hr@okdemo",
        description="Requested refundable registration deposit via UPI bluepebble.hr@okdemo.",
        evidenceFiles=["deposit_screenshot.png"],
        entities=extract_report_entities(
            offer_id="BP-2207",
            domain="bluepebble-careers.example",
            phone="+91 90000 11122",
            payment_id="bluepebble.hr@okdemo",
            description="Requested refundable registration deposit via UPI bluepebble.hr@okdemo.",
        ),
        status="Reported",
        createdAt=t2,
        updatedAt=t2,
        reporterRole="Candidate",
        history=[],
        rightOfReply=RightOfReply(),
        appeals=[],
        reviewerApproval=False,
    )

    audit = [
        AuditEventResponse(
            id="EVT-0001",
            at=t1,
            actor="Company / HR",
            action="Issuer review finalised",
            relatedRecord="REC-1000",
            description="Seeded confirmed original offer REC-1000.",
        )
    ]

    return [confirmed_offer], [grant], [rpt1], blacklist, audit


class InMemoryRepository(OfferGuardRepository):
    mode = "memory"

    def __init__(self, seed: bool = True) -> None:
        if seed:
            offers, grants, reports, blacklist, audit = build_seed_data()
        else:
            offers, grants, reports, blacklist, audit = [], [], [], [], []
        self._offers: dict[str, OfferResponse] = {o.id: o for o in offers}
        self._grants: dict[str, ShareGrantResponse] = {g.id: g for g in grants}
        self._reports: dict[str, FraudReportResponse] = {r.id: r for r in reports}
        self._blacklist: list[BlacklistEntryResponse] = list(blacklist)
        self._audit: list[AuditEventResponse] = list(audit)

    async def list_offers(self) -> list[OfferResponse]:
        return list(self._offers.values())

    async def get_offer(self, offer_id: str) -> OfferResponse | None:
        return self._offers.get(offer_id)

    async def save_offer(self, offer: OfferResponse) -> OfferResponse:
        self._offers[offer.id] = offer
        return offer

    async def list_grants(self) -> list[ShareGrantResponse]:
        out: list[ShareGrantResponse] = []
        for g in self._grants.values():
            out.append(g.model_copy(update={"status": compute_grant_status(g)}))
        return out

    async def get_grant(self, grant_id: str) -> ShareGrantResponse | None:
        g = self._grants.get(grant_id)
        if g is None:
            return None
        return g.model_copy(update={"status": compute_grant_status(g)})

    async def save_grant(self, grant: ShareGrantResponse) -> ShareGrantResponse:
        updated = grant.model_copy(update={"status": compute_grant_status(grant)})
        self._grants[grant.id] = updated
        return updated

    async def list_reports(self) -> list[FraudReportResponse]:
        return list(self._reports.values())

    async def get_report(self, report_id: str) -> FraudReportResponse | None:
        return self._reports.get(report_id)

    async def save_report(self, report: FraudReportResponse) -> FraudReportResponse:
        self._reports[report.id] = report
        return report

    async def list_blacklist(self) -> list[BlacklistEntryResponse]:
        return list(self._blacklist)

    async def save_blacklist_entry(self, entry: BlacklistEntryResponse) -> BlacklistEntryResponse:
        self._blacklist.append(entry)
        return entry

    async def list_audit_events(self) -> list[AuditEventResponse]:
        return list(self._audit)

    async def append_audit_event(self, event: AuditEventResponse) -> AuditEventResponse:
        self._audit.append(event)
        return event


class MongoRepository(OfferGuardRepository):
    mode = "mongodb"

    def __init__(self, db: AsyncIOMotorDatabase) -> None:
        self.db = db

    @staticmethod
    def _clean(doc: dict[str, Any] | None) -> dict[str, Any] | None:
        if doc is None:
            return None
        doc.pop("_id", None)
        return doc

    async def list_offers(self) -> list[OfferResponse]:
        try:
            docs = await self.db.offers.find().to_list(1000)
            return [OfferResponse(**self._clean(d)) for d in docs if d]  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to list offers: {exc}") from exc

    async def get_offer(self, offer_id: str) -> OfferResponse | None:
        try:
            doc = await self.db.offers.find_one({"id": offer_id})
            return OfferResponse(**self._clean(doc)) if doc else None  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to fetch offer {offer_id}: {exc}") from exc

    async def save_offer(self, offer: OfferResponse) -> OfferResponse:
        try:
            await self.db.offers.replace_one({"id": offer.id}, offer.model_dump(), upsert=True)
            return offer
        except Exception as exc:
            raise StorageError(f"Failed to save offer {offer.id}: {exc}") from exc

    async def list_grants(self) -> list[ShareGrantResponse]:
        try:
            docs = await self.db.grants.find().to_list(1000)
            out: list[ShareGrantResponse] = []
            for d in docs:
                g = ShareGrantResponse(**self._clean(d))  # type: ignore[arg-type]
                out.append(g.model_copy(update={"status": compute_grant_status(g)}))
            return out
        except Exception as exc:
            raise StorageError(f"Failed to list grants: {exc}") from exc

    async def get_grant(self, grant_id: str) -> ShareGrantResponse | None:
        try:
            doc = await self.db.grants.find_one({"id": grant_id})
            if not doc:
                return None
            g = ShareGrantResponse(**self._clean(doc))  # type: ignore[arg-type]
            return g.model_copy(update={"status": compute_grant_status(g)})
        except Exception as exc:
            raise StorageError(f"Failed to fetch grant {grant_id}: {exc}") from exc

    async def save_grant(self, grant: ShareGrantResponse) -> ShareGrantResponse:
        try:
            updated = grant.model_copy(update={"status": compute_grant_status(grant)})
            await self.db.grants.replace_one({"id": updated.id}, updated.model_dump(), upsert=True)
            return updated
        except Exception as exc:
            raise StorageError(f"Failed to save grant {grant.id}: {exc}") from exc

    async def list_reports(self) -> list[FraudReportResponse]:
        try:
            docs = await self.db.reports.find().to_list(1000)
            return [FraudReportResponse(**self._clean(d)) for d in docs if d]  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to list reports: {exc}") from exc

    async def get_report(self, report_id: str) -> FraudReportResponse | None:
        try:
            doc = await self.db.reports.find_one({"id": report_id})
            return FraudReportResponse(**self._clean(doc)) if doc else None  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to fetch report {report_id}: {exc}") from exc

    async def save_report(self, report: FraudReportResponse) -> FraudReportResponse:
        try:
            await self.db.reports.replace_one({"id": report.id}, report.model_dump(), upsert=True)
            return report
        except Exception as exc:
            raise StorageError(f"Failed to save report {report.id}: {exc}") from exc

    async def list_blacklist(self) -> list[BlacklistEntryResponse]:
        try:
            docs = await self.db.blacklist.find().to_list(1000)
            return [BlacklistEntryResponse(**self._clean(d)) for d in docs if d]  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to list blacklist: {exc}") from exc

    async def save_blacklist_entry(self, entry: BlacklistEntryResponse) -> BlacklistEntryResponse:
        try:
            await self.db.blacklist.replace_one({"id": entry.id}, entry.model_dump(), upsert=True)
            return entry
        except Exception as exc:
            raise StorageError(f"Failed to save blacklist entry {entry.id}: {exc}") from exc

    async def list_audit_events(self) -> list[AuditEventResponse]:
        try:
            docs = await self.db.audit_events.find().to_list(2000)
            return [AuditEventResponse(**self._clean(d)) for d in docs if d]  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to list audit events: {exc}") from exc

    async def append_audit_event(self, event: AuditEventResponse) -> AuditEventResponse:
        try:
            await self.db.audit_events.insert_one(event.model_dump())
            return event
        except Exception as exc:
            raise StorageError(f"Failed to append audit event {event.id}: {exc}") from exc


def make_audit_event(actor: str, action: str, related_record: str, description: str) -> AuditEventResponse:
    return AuditEventResponse(
        id=f"EVT-{uuid4().hex[:8].upper()}",
        at=utc_now_iso(),
        actor=actor,
        action=action,
        relatedRecord=related_record,
        description=description,
    )

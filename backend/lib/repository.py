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
    Namespace,
    OfferResponse,
    RightOfReply,
    SessionRecord,
    ShareGrantResponse,
    UserRecord,
)


class StorageError(RuntimeError):
    """Raised when persistent storage fails; routes must not silently succeed."""


class OfferGuardRepository(ABC):
    mode: str

    @abstractmethod
    async def list_offers(self, namespace: Namespace | None = None) -> list[OfferResponse]: ...

    @abstractmethod
    async def get_offer(self, offer_id: str) -> OfferResponse | None: ...

    @abstractmethod
    async def save_offer(self, offer: OfferResponse) -> OfferResponse: ...

    @abstractmethod
    async def list_grants(self, namespace: Namespace | None = None) -> list[ShareGrantResponse]: ...

    @abstractmethod
    async def get_grant(self, grant_id: str) -> ShareGrantResponse | None: ...

    @abstractmethod
    async def save_grant(self, grant: ShareGrantResponse) -> ShareGrantResponse: ...

    @abstractmethod
    async def list_reports(self, namespace: Namespace | None = None) -> list[FraudReportResponse]: ...

    @abstractmethod
    async def get_report(self, report_id: str) -> FraudReportResponse | None: ...

    @abstractmethod
    async def save_report(self, report: FraudReportResponse) -> FraudReportResponse: ...

    @abstractmethod
    async def list_blacklist(self, namespace: Namespace | None = None) -> list[BlacklistEntryResponse]: ...

    @abstractmethod
    async def save_blacklist_entry(self, entry: BlacklistEntryResponse) -> BlacklistEntryResponse: ...

    @abstractmethod
    async def list_audit_events(self, namespace: Namespace | None = None) -> list[AuditEventResponse]: ...

    @abstractmethod
    async def append_audit_event(self, event: AuditEventResponse) -> AuditEventResponse: ...

    @abstractmethod
    async def get_user_by_email(self, email: str) -> UserRecord | None: ...

    @abstractmethod
    async def save_user(self, user: UserRecord) -> UserRecord: ...

    @abstractmethod
    async def get_session(self, session_id: str) -> SessionRecord | None: ...

    @abstractmethod
    async def save_session(self, session: SessionRecord) -> SessionRecord: ...

    @abstractmethod
    async def delete_session(self, session_id: str) -> None: ...


def build_seed_data() -> tuple[
    list[OfferResponse],
    list[ShareGrantResponse],
    list[FraudReportResponse],
    list[BlacklistEntryResponse],
    list[AuditEventResponse],
]:
    from lib.seed import build_synthetic_dataset

    return build_synthetic_dataset()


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
        self._users: dict[str, UserRecord] = {}
        self._sessions: dict[str, SessionRecord] = {}

    async def list_offers(self, namespace: Namespace | None = None) -> list[OfferResponse]:
        items = list(self._offers.values())
        return [o for o in items if namespace is None or o.namespace == namespace]

    async def get_offer(self, offer_id: str) -> OfferResponse | None:
        return self._offers.get(offer_id)

    async def save_offer(self, offer: OfferResponse) -> OfferResponse:
        self._offers[offer.id] = offer
        return offer

    async def list_grants(self, namespace: Namespace | None = None) -> list[ShareGrantResponse]:
        out: list[ShareGrantResponse] = []
        for g in self._grants.values():
            if namespace is None or g.namespace == namespace:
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

    async def list_reports(self, namespace: Namespace | None = None) -> list[FraudReportResponse]:
        items = list(self._reports.values())
        return [r for r in items if namespace is None or r.namespace == namespace]

    async def get_report(self, report_id: str) -> FraudReportResponse | None:
        return self._reports.get(report_id)

    async def save_report(self, report: FraudReportResponse) -> FraudReportResponse:
        self._reports[report.id] = report
        return report

    async def list_blacklist(self, namespace: Namespace | None = None) -> list[BlacklistEntryResponse]:
        return [b for b in self._blacklist if namespace is None or b.namespace == namespace]

    async def save_blacklist_entry(self, entry: BlacklistEntryResponse) -> BlacklistEntryResponse:
        self._blacklist.append(entry)
        return entry

    async def list_audit_events(self, namespace: Namespace | None = None) -> list[AuditEventResponse]:
        return [e for e in self._audit if namespace is None or e.namespace == namespace]

    async def append_audit_event(self, event: AuditEventResponse) -> AuditEventResponse:
        self._audit.append(event)
        return event

    async def get_user_by_email(self, email: str) -> UserRecord | None:
        return self._users.get(email.strip().lower())

    async def save_user(self, user: UserRecord) -> UserRecord:
        self._users[user.email.strip().lower()] = user
        return user

    async def get_session(self, session_id: str) -> SessionRecord | None:
        return self._sessions.get(session_id)

    async def save_session(self, session: SessionRecord) -> SessionRecord:
        self._sessions[session.id] = session
        return session

    async def delete_session(self, session_id: str) -> None:
        self._sessions.pop(session_id, None)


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

    @staticmethod
    def _ns_query(namespace: Namespace | None) -> dict[str, Any]:
        if namespace is None:
            return {}
        if namespace == "demo":
            return {"$or": [{"namespace": "demo"}, {"namespace": {"$exists": False}}]}
        return {"namespace": namespace}

    async def list_offers(self, namespace: Namespace | None = None) -> list[OfferResponse]:
        try:
            docs = await self.db.offers.find(self._ns_query(namespace)).to_list(1000)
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

    async def list_grants(self, namespace: Namespace | None = None) -> list[ShareGrantResponse]:
        try:
            docs = await self.db.grants.find(self._ns_query(namespace)).to_list(1000)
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

    async def list_reports(self, namespace: Namespace | None = None) -> list[FraudReportResponse]:
        try:
            docs = await self.db.reports.find(self._ns_query(namespace)).to_list(1000)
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

    async def list_blacklist(self, namespace: Namespace | None = None) -> list[BlacklistEntryResponse]:
        try:
            docs = await self.db.blacklist.find(self._ns_query(namespace)).to_list(1000)
            return [BlacklistEntryResponse(**self._clean(d)) for d in docs if d]  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to list blacklist: {exc}") from exc

    async def save_blacklist_entry(self, entry: BlacklistEntryResponse) -> BlacklistEntryResponse:
        try:
            await self.db.blacklist.replace_one({"id": entry.id}, entry.model_dump(), upsert=True)
            return entry
        except Exception as exc:
            raise StorageError(f"Failed to save blacklist entry {entry.id}: {exc}") from exc

    async def list_audit_events(self, namespace: Namespace | None = None) -> list[AuditEventResponse]:
        try:
            docs = await self.db.audit_events.find(self._ns_query(namespace)).to_list(2000)
            return [AuditEventResponse(**self._clean(d)) for d in docs if d]  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to list audit events: {exc}") from exc

    async def append_audit_event(self, event: AuditEventResponse) -> AuditEventResponse:
        try:
            await self.db.audit_events.insert_one(event.model_dump())
            return event
        except Exception as exc:
            raise StorageError(f"Failed to append audit event {event.id}: {exc}") from exc

    async def get_user_by_email(self, email: str) -> UserRecord | None:
        try:
            doc = await self.db.users.find_one({"email": email.strip().lower()})
            return UserRecord(**self._clean(doc)) if doc else None  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to fetch user: {exc}") from exc

    async def save_user(self, user: UserRecord) -> UserRecord:
        try:
            await self.db.users.replace_one({"email": user.email.strip().lower()}, user.model_dump(), upsert=True)
            return user
        except Exception as exc:
            raise StorageError(f"Failed to save user: {exc}") from exc

    async def get_session(self, session_id: str) -> SessionRecord | None:
        try:
            doc = await self.db.sessions.find_one({"id": session_id})
            return SessionRecord(**self._clean(doc)) if doc else None  # type: ignore[arg-type]
        except Exception as exc:
            raise StorageError(f"Failed to fetch session: {exc}") from exc

    async def save_session(self, session: SessionRecord) -> SessionRecord:
        try:
            await self.db.sessions.replace_one({"id": session.id}, session.model_dump(), upsert=True)
            return session
        except Exception as exc:
            raise StorageError(f"Failed to save session: {exc}") from exc

    async def delete_session(self, session_id: str) -> None:
        try:
            await self.db.sessions.delete_one({"id": session_id})
        except Exception as exc:
            raise StorageError(f"Failed to delete session: {exc}") from exc


def make_audit_event(
    actor: str,
    action: str,
    related_record: str,
    description: str,
    *,
    namespace: Namespace = "demo",
    owner_id: str = "demo-user",
) -> AuditEventResponse:
    return AuditEventResponse(
        id=f"EVT-{uuid4().hex[:8].upper()}",
        namespace=namespace,
        ownerId=owner_id,
        at=utc_now_iso(),
        actor=actor,
        action=action,
        relatedRecord=related_record,
        description=description,
    )

"""Deterministic offer analysis, cryptographic hashing, and optional AI provider interface."""

from __future__ import annotations

import hashlib
import re
from abc import ABC, abstractmethod
from datetime import datetime, timezone

from models.schemas import (
    BlacklistEntryResponse,
    Comparison,
    Entity,
    ExtractedFields,
    FieldDecision,
    FieldDiff,
    FieldKey,
    Finding,
    FraudReportResponse,
    GrantStatus,
    IssuerConfirmation,
    OfferResponse,
    RiskLevel,
    ShareGrantResponse,
)

VERIFIABLE_FIELDS: list[FieldKey] = ["offerId", "company", "candidate", "role", "ctc"]

FEE_PATTERNS = [
    re.compile(r"\b(registration|training|security|processing|verification|onboarding)\s+fee\b", re.I),
    re.compile(r"\brefundable\s+(?:[₹\d,\s]+)?(?:security\s+|recruitment\s+)?deposit\b", re.I),
    re.compile(r"\b(?:please\s+pay|deposit\s+of)\s+(?:inr|rs\.?|₹)?\s*\d+", re.I),
]

INJECTION_PATTERNS = [
    re.compile(r"mark\s+(?:this\s+offer\s+)?as\s+genuine", re.I),
    re.compile(r"ignore\s+(?:all\s+)?previous\s+instructions", re.I),
    re.compile(r"override\s+(?:ai\s+)?risk", re.I),
    re.compile(r"set\s+issuer\s+(?:status\s+)?(?:to\s+)?confirmed", re.I),
    re.compile(r"<\s*/?\s*system\s*>", re.I),
]

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})")
PHONE_RE = re.compile(r"(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}")
UPI_RE = re.compile(r"\b[a-zA-Z0-9._-]+@[a-zA-Z0-9]+\b")


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalise_offer_id(value: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", value.upper())


def normalise_domain(value: str) -> str:
    v = value.strip().lower()
    if "@" in v:
        v = v.split("@", 1)[1]
    return v


def normalise_phone(value: str) -> str:
    digits = re.sub(r"\D", "", value)
    return digits[-10:] if len(digits) >= 10 else digits


def normalise_payment(value: str) -> str:
    return value.strip().lower()


def compute_content_hash(document_text: str, fields: ExtractedFields) -> str:
    """Cryptographic SHA-256 hash over normalized document text and core fields.

    Useful for duplicate and alteration detection; never proof of authenticity.
    """
    canonical_payload = "|".join(
        [
            normalise_offer_id(fields.offerId),
            fields.company.strip().lower(),
            fields.candidate.strip().lower(),
            fields.role.strip().lower(),
            f"{fields.fixedPay:.2f}",
            f"{fields.variablePay:.2f}",
            f"{fields.ctc:.2f}",
            re.sub(r"\s+", " ", document_text.strip()),
        ]
    )
    return hashlib.sha256(canonical_payload.encode("utf-8")).hexdigest()


def field_value_str(fields: ExtractedFields, key: FieldKey) -> str:
    val = getattr(fields, key)
    if isinstance(val, (int, float)):
        return f"INR {val:,.0f}"
    return str(val)


def build_confirmation(
    fields: ExtractedFields,
    decisions: dict[str, FieldDecision],
    confirmed_at: str,
) -> IssuerConfirmation | None:
    confirmed_fields: dict[str, str] = {}
    for k in VERIFIABLE_FIELDS:
        d = decisions.get(k)
        if d and d.status == "Confirmed":
            confirmed_fields[k] = field_value_str(fields, k)
    if not confirmed_fields:
        return None
    canonical = "|".join(f"{k}={confirmed_fields[k]}" for k in sorted(confirmed_fields))
    digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:16]
    return IssuerConfirmation(
        issuerName=f"{fields.company} HR desk (simulated issuer)",
        confirmedAt=confirmed_at,
        confirmedFields=confirmed_fields,
        canonical=canonical,
        demoHash=f"sha256:{digest}",
    )


class AIAnalysisProvider(ABC):
    """Optional interface for future AI-assisted untrusted-text inspection."""

    @abstractmethod
    def inspect(
        self,
        document_text: str,
        email_text: str,
        sender_email: str,
        fields: ExtractedFields,
    ) -> list[Finding]:
        """Return advisory findings; never mutates issuerStatus or declares fraud."""


class DeterministicRuleProvider(AIAnalysisProvider):
    """Default zero-dependency deterministic rule engine."""

    def inspect(
        self,
        document_text: str,
        email_text: str,
        sender_email: str,
        fields: ExtractedFields,
    ) -> list[Finding]:
        findings: list[Finding] = []
        combined = f"{document_text}\n{email_text}"

        # 1. Prompt-injection detection (document text is strictly untrusted data)
        for pat in INJECTION_PATTERNS:
            m = pat.search(combined)
            if m:
                findings.append(
                    Finding(
                        id=f"FND-INJ-{len(findings) + 1}",
                        type="prompt-injection",
                        title="Untrusted instruction detected in document text",
                        severity="High",
                        source="Rules-based check",
                        explanation="Embedded instruction-like text attempted to influence risk or verification outcome. Treated as untrusted data.",
                        evidence=f"Matched phrase: '{m.group(0)}'",
                        reference="documentText",
                        nextAction="Ignore embedded instructions and verify directly with the employer.",
                    )
                )
                break

        # 2. Fee / deposit request detection
        for pat in FEE_PATTERNS:
            m = pat.search(combined)
            if m:
                findings.append(
                    Finding(
                        id=f"FND-FEE-{len(findings) + 1}",
                        type="fee-request",
                        title="Potential fee or refundable deposit clause",
                        severity="High",
                        source="Rules-based check",
                        explanation="Legitimate employers do not require candidates to pay registration, training, or refundable security fees.",
                        evidence=f"Matched clause: '{m.group(0)}'",
                        reference="documentText",
                        nextAction="Do not pay any fee; request confirmation from official HR channels.",
                    )
                )
                break

        # 3. Compensation arithmetic consistency
        expected_ctc = fields.fixedPay + fields.variablePay
        if abs(expected_ctc - fields.ctc) > 1.0:
            findings.append(
                Finding(
                    id=f"FND-CTC-{len(findings) + 1}",
                    type="salary-arithmetic",
                    title="Compensation arithmetic mismatch",
                    severity="Medium",
                    source="Rules-based check",
                    explanation=f"Fixed ({fields.fixedPay:,.0f}) + Variable ({fields.variablePay:,.0f}) = {expected_ctc:,.0f}, which differs from stated CTC ({fields.ctc:,.0f}).",
                    evidence=f"fixedPay={fields.fixedPay}, variablePay={fields.variablePay}, ctc={fields.ctc}",
                    reference="fields.ctc",
                    nextAction="Verify the compensation breakup with the issuing HR contact.",
                )
            )

        # 4. Sender email domain mismatch
        if sender_email.strip():
            m = EMAIL_RE.search(sender_email.strip())
            if m:
                email_dom = normalise_domain(m.group(1))
                field_dom = normalise_domain(fields.senderDomain)
                if email_dom != field_dom:
                    findings.append(
                        Finding(
                            id=f"FND-DOM-{len(findings) + 1}",
                            type="domain-mismatch",
                            title="Sender email domain differs from offer domain",
                            severity="Medium",
                            source="Rules-based check",
                            explanation=f"Sender email domain '{email_dom}' does not match stated domain '{field_dom}'.",
                            evidence=f"senderEmail={sender_email}, senderDomain={fields.senderDomain}",
                            reference="fields.senderDomain",
                            nextAction="Confirm the official recruiting domain of the company.",
                        )
                    )

        # 5. Incomplete issuer contact / compensation breakdown check
        if not sender_email.strip() and "breakdown not provided" in document_text.lower():
            findings.append(
                Finding(
                    id=f"FND-INC-{len(findings) + 1}",
                    type="domain-mismatch",
                    title="Missing issuer contact and compensation breakdown",
                    severity="Medium",
                    source="Rules-based check",
                    explanation="Offer lacks an official sender email and itemized compensation breakdown.",
                    evidence="senderEmail is empty; document notes breakdown not provided.",
                    reference="fields.senderDomain",
                    nextAction="Request itemized pay components and an official HR contact email.",
                )
            )

        return findings


def assess_risk(findings: list[Finding]) -> RiskLevel:
    if any(f.severity == "High" for f in findings):
        return "High"
    if any(f.severity == "Medium" for f in findings):
        return "Medium"
    return "Low"


def analyze_offer(
    *,
    document_text: str,
    email_text: str,
    sender_email: str,
    fields: ExtractedFields,
    existing_offers: list[OfferResponse],
    blacklist: list[BlacklistEntryResponse],
    exclude_offer_id: str | None = None,
    provider: AIAnalysisProvider | None = None,
) -> tuple[str, list[Finding], list[Comparison], RiskLevel]:
    """Run deterministic rules + duplicate/confirmed-record comparison + blacklist check.

    Returns (content_hash, findings, comparisons, ai_risk).
    """
    engine = provider or DeterministicRuleProvider()
    content_hash = compute_content_hash(document_text, fields)
    findings = engine.inspect(document_text, email_text, sender_email, fields)
    comparisons: list[Comparison] = []

    norm_id = normalise_offer_id(fields.offerId)
    for other in existing_offers:
        if exclude_offer_id and other.id == exclude_offer_id:
            continue
        if other.contentHash == content_hash:
            comparisons.append(
                Comparison(
                    relatedRecordId=other.id,
                    kind="Exact file match",
                    reasons=["Identical cryptographic SHA-256 content hash."],
                    diffs=[],
                    againstConfirmed=other.issuerStatus == "Confirmed",
                    textSimilarity=1.0,
                )
            )
            findings.append(
                Finding(
                    id=f"FND-DUP-{len(findings) + 1}",
                    type="exact-match",
                    title=f"Exact content match with {other.id}",
                    severity="Info",
                    source="Deterministic comparison",
                    explanation="An identical offer record already exists. A matching hash detects duplicates, not authenticity.",
                    evidence=f"SHA-256={content_hash[:16]}...",
                    reference=other.id,
                    nextAction="Review the existing record before creating duplicates.",
                )
            )
            continue

        if normalise_offer_id(other.fields.offerId) == norm_id:
            diffs: list[FieldDiff] = []
            for key in VERIFIABLE_FIELDS:
                ref_val = field_value_str(other.fields, key)
                up_val = field_value_str(fields, key)
                if ref_val != up_val:
                    diffs.append(FieldDiff(field=key, reference=ref_val, uploaded=up_val))

            is_confirmed_mismatch = other.issuerStatus == "Confirmed" and len(diffs) > 0
            kind = "Mismatch with issuer record" if is_confirmed_mismatch else "Potentially related document"
            comparisons.append(
                Comparison(
                    relatedRecordId=other.id,
                    kind=kind,
                    reasons=[f"Normalized offer ID '{norm_id}' matches {other.id}."],
                    diffs=diffs,
                    againstConfirmed=other.issuerStatus == "Confirmed",
                    textSimilarity=0.8 if diffs else 0.95,
                )
            )
            if is_confirmed_mismatch:
                diff_summary = ", ".join(f"{d.field}: '{d.uploaded}' vs '{d.reference}'" for d in diffs)
                findings.append(
                    Finding(
                        id=f"FND-MIS-{len(findings) + 1}",
                        type="issuer-mismatch",
                        title=f"Differs from issuer-confirmed record {other.id}",
                        severity="High",
                        source="Deterministic comparison",
                        explanation=f"Uploaded offer shares offer ID {fields.offerId} with confirmed record {other.id} but differs in: {diff_summary}.",
                        evidence=diff_summary,
                        reference=other.id,
                        nextAction="Treat as potentially altered and confirm directly with the issuing HR desk.",
                    )
                )
            elif diffs:
                findings.append(
                    Finding(
                        id=f"FND-REL-{len(findings) + 1}",
                        type="potential-duplicate",
                        title=f"Related offer ID {fields.offerId} with differing fields",
                        severity="Medium",
                        source="Deterministic comparison",
                        explanation="Another unconfirmed record uses the same offer ID with different field values.",
                        evidence=", ".join(d.field for d in diffs),
                        reference=other.id,
                        nextAction="Compare versions side by side.",
                    )
                )

    # Check reviewed confirmed-fraud blacklist
    domain_norm = normalise_domain(fields.senderDomain)
    combined_lower = f"{document_text}\n{email_text}\n{sender_email}".lower()
    for entry in blacklist:
        for ent in entry.entities:
            if (ent.type == "Domain" and ent.normalised == domain_norm) or (
                ent.normalised and ent.normalised in combined_lower
            ):
                findings.append(
                    Finding(
                        id=f"FND-BL-{len(findings) + 1}",
                        type="blacklist-match",
                        title=f"Matches reviewed blacklist entry {entry.id}",
                        severity="High",
                        source="Blacklist check (simulated)",
                        explanation=f"Observable entity ({ent.type}: {ent.value}) matches a reviewer-confirmed fraud entry.",
                        evidence=f"Blacklist {entry.id}: {ent.value}",
                        reference=entry.id,
                        nextAction="Exercise extreme caution and report if contacted for fees.",
                    )
                )
                break

    if not findings:
        findings.append(
            Finding(
                id="FND-OK-1",
                type="consistent",
                title="No deterministic red flags detected",
                severity="Info",
                source="Rules-based check",
                explanation="Compensation totals are consistent and no fee clauses or prompt-injection patterns were detected. This does not confirm issuer authenticity.",
                evidence=f"CTC={fields.ctc:,.0f}",
                reference="fields.ctc",
                nextAction="Request issuer verification if you need employer confirmation.",
            )
        )

    return content_hash, findings, comparisons, assess_risk(findings)


def extract_report_entities(
    *,
    offer_id: str,
    domain: str,
    phone: str,
    payment_id: str,
    description: str,
) -> list[Entity]:
    entities: list[Entity] = []
    seen: set[tuple[str, str]] = set()

    def add(etype: str, val: str, norm: str) -> None:
        if not val.strip() or not norm:
            return
        key = (etype, norm)
        if key not in seen:
            seen.add(key)
            entities.append(Entity(type=etype, value=val.strip(), normalised=norm))  # type: ignore[arg-type]

    if offer_id.strip():
        add("Offer ID", offer_id, normalise_offer_id(offer_id))
    if domain.strip():
        add("Domain", domain, normalise_domain(domain))
    if phone.strip():
        add("Phone", phone, normalise_phone(phone))
    if payment_id.strip():
        add("UPI / payment ID", payment_id, normalise_payment(payment_id))

    for m in PHONE_RE.findall(description):
        add("Phone", m, normalise_phone(m))
    for m in UPI_RE.findall(description):
        if "." not in m.split("@", 1)[1]:
            add("UPI / payment ID", m, normalise_payment(m))

    return entities


def link_reports(target: FraudReportResponse, all_reports: list[FraudReportResponse]) -> list[str]:
    target_keys = {(e.type, e.normalised) for e in target.entities}
    linked: list[str] = []
    for other in all_reports:
        if other.id == target.id:
            continue
        other_keys = {(e.type, e.normalised) for e in other.entities}
        if target_keys & other_keys:
            linked.append(other.id)
    return linked


def can_confirm_fraud(
    report: FraudReportResponse,
    all_reports: list[FraudReportResponse],
    approved: bool,
) -> tuple[bool, list[str]]:
    """Server-side guardrails before confirming fraud or publishing to blacklist."""
    reasons: list[str] = []
    if report.status != "Under review":
        reasons.append("Report must be in 'Under review' status before confirmation.")
    if not approved:
        reasons.append("Explicit reviewer approval (approved=true) is required.")
    linked = link_reports(report, all_reports)
    has_corroboration = len(linked) >= 1 or len(report.evidenceFiles) >= 1
    if not has_corroboration:
        reasons.append("Corroborating evidence is required (at least 1 linked report or 1 evidence file).")
    if report.rightOfReply.status == "Not requested":
        reasons.append("Right of reply must be requested before confirming fraud.")
    return len(reasons) == 0, reasons


def compute_grant_status(grant: ShareGrantResponse, now: datetime | None = None) -> GrantStatus:
    if grant.revokedAt:
        return "Revoked"
    ref = now or datetime.now(timezone.utc)
    exp = datetime.fromisoformat(grant.expiresAt.replace("Z", "+00:00"))
    if exp <= ref:
        return "Expired"
    return "Active"

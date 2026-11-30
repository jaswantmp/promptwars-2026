"""Pydantic v2 schemas for the OfferGuard AI REST API."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator

Namespace = Literal["demo", "registered"]
AuthMode = Literal["registered", "demo", "anonymous"]
IssuerStatus = Literal["Unverified", "Pending", "Confirmed", "Disputed"]
RiskLevel = Literal["Low", "Medium", "High"]
Severity = Literal["Info", "Low", "Medium", "High"]
CaseStatus = Literal["Reported", "Under review", "Confirmed fraud", "Dismissed"]
DemoRole = Literal["Candidate", "Company / HR", "Reviewer", "Recipient Preview"]
ShareField = Literal["fixedPay", "variablePay", "ctc", "role", "company"]
FieldKey = Literal[
    "offerId",
    "company",
    "candidate",
    "role",
    "fixedPay",
    "variablePay",
    "ctc",
    "joiningDate",
    "senderDomain",
]
FindingType = Literal[
    "salary-arithmetic",
    "fee-request",
    "prompt-injection",
    "issuer-mismatch",
    "potential-duplicate",
    "exact-match",
    "domain-mismatch",
    "blacklist-match",
    "ai-observation",
    "consistent",
]
FindingSource = Literal[
    "AI-style analysis (simulated)",
    "Gemini AI analysis (advisory)",
    "Rules-based check",
    "Deterministic comparison",
    "Blacklist check (simulated)",
]
GrantStatus = Literal["Active", "Revoked", "Expired"]
EntityType = Literal["Domain", "Phone", "UPI / payment ID", "Offer ID", "Document fingerprint"]


class ExtractedFields(BaseModel):
    offerId: str = Field(..., min_length=1, max_length=100)
    company: str = Field(..., min_length=1, max_length=160)
    candidate: str = Field(..., min_length=1, max_length=160)
    role: str = Field(..., min_length=1, max_length=160)
    fixedPay: float = Field(..., ge=0)
    variablePay: float = Field(0, ge=0)
    ctc: float = Field(..., ge=0)
    joiningDate: str = Field(..., min_length=1, max_length=80)
    senderDomain: str = Field(..., min_length=1, max_length=160)
    location: str = Field("", max_length=160)


class Finding(BaseModel):
    id: str
    type: FindingType
    title: str
    severity: Severity
    source: FindingSource
    explanation: str
    evidence: str
    reference: str
    nextAction: str


class FieldDiff(BaseModel):
    field: FieldKey
    reference: str
    uploaded: str


class Comparison(BaseModel):
    relatedRecordId: str
    kind: Literal["Exact file match", "Potentially related document", "Mismatch with issuer record"]
    reasons: list[str]
    diffs: list[FieldDiff]
    againstConfirmed: bool
    textSimilarity: float


class FieldDecision(BaseModel):
    status: Literal["Confirmed", "Disputed"]
    reason: str | None = None
    at: str
    by: str


class IssuerConfirmation(BaseModel):
    issuerName: str
    confirmedAt: str
    confirmedFields: dict[str, str]
    canonical: str
    demoHash: str


class VerificationEvent(BaseModel):
    id: str
    at: str
    action: Literal["Verification requested", "Field confirmed", "Field disputed", "Review finalised", "Mismatch detected"]
    actor: str
    detail: str


class OfferCreate(BaseModel):
    label: str = Field("Uploaded Offer", min_length=1, max_length=160)
    fileName: str = Field(..., min_length=1, max_length=255)
    fileType: str = Field("application/pdf", max_length=100)
    fileSize: int = Field(0, ge=0)
    senderEmail: str = Field("", max_length=200)
    emailText: str = Field("", max_length=10000)
    documentText: str = Field(..., min_length=1, max_length=50000)
    fields: ExtractedFields


class OfferUpdate(BaseModel):
    label: str | None = Field(None, min_length=1, max_length=160)
    senderEmail: str | None = Field(None, max_length=200)
    demoNote: str | None = Field(None, max_length=1000)


class OfferResponse(BaseModel):
    id: str
    namespace: Namespace = "demo"
    ownerId: str = "demo-user"
    label: str
    fileName: str
    fileType: str
    fileSize: int
    uploadedAt: str
    updatedAt: str
    uploadedBy: str
    senderEmail: str
    contentHash: str
    companyDomain: str
    fields: ExtractedFields
    aiRisk: RiskLevel
    issuerStatus: IssuerStatus
    findings: list[Finding]
    comparisons: list[Comparison]
    fieldDecisions: dict[str, FieldDecision] = Field(default_factory=dict)
    confirmation: IssuerConfirmation | None = None
    verificationHistory: list[VerificationEvent] = Field(default_factory=list)
    demoNote: str | None = None


class AnalyzeRequest(BaseModel):
    offerId: str | None = Field(None, description="Optional existing offer record ID to re-analyze.")
    label: str = Field("Analyzed Offer", min_length=1, max_length=160)
    fileName: str = Field("offer_letter.pdf", min_length=1, max_length=255)
    senderEmail: str = Field("", max_length=200)
    emailText: str = Field("", max_length=10000)
    documentText: str = Field(..., min_length=1, max_length=50000)
    fields: ExtractedFields


class AnalyzeResponse(BaseModel):
    offer: OfferResponse
    analysisMethod: Literal["gemini+deterministic", "deterministic-only", "deterministic-fallback"] = "deterministic-only"
    geminiModel: str | None = None
    fallbackReason: str | None = None
    integrityNote: str = "A cryptographic hash detects duplicates or alterations; it is not proof of authenticity."
    aiDisclaimer: str = "AI risk findings are advisory only and never confirm an issuer or prove fraud."


class VerificationDecisionRequest(BaseModel):
    field: FieldKey
    decision: Literal["Confirmed", "Disputed"]
    reason: str | None = Field(None, max_length=500)
    finalise: bool = False


class VerificationResponse(BaseModel):
    offerId: str
    issuerStatus: IssuerStatus
    aiRisk: RiskLevel
    fieldDecisions: dict[str, FieldDecision]
    confirmation: IssuerConfirmation | None
    verificationHistory: list[VerificationEvent]


class ShareGrantCreate(BaseModel):
    offerRecordId: str = Field(..., min_length=1)
    fields: list[ShareField] = Field(..., min_length=1)
    recipient: str = Field(..., min_length=1, max_length=200)
    purpose: str = Field(..., min_length=1, max_length=300)
    expiresInDays: int = Field(7, ge=1, le=90)

    @field_validator("fields")
    @classmethod
    def unique_fields(cls, v: list[ShareField]) -> list[ShareField]:
        return list(dict.fromkeys(v))


class ShareGrantResponse(BaseModel):
    id: str
    namespace: Namespace = "demo"
    ownerId: str = "demo-user"
    offerRecordId: str
    fields: list[ShareField]
    recipient: str
    purpose: str
    createdAt: str
    expiresAt: str
    revokedAt: str | None = None
    status: GrantStatus


class ShareGrantPreviewResponse(BaseModel):
    grantId: str
    recipient: str
    purpose: str
    status: GrantStatus
    expiresAt: str
    issuerStatus: IssuerStatus
    sharedFields: dict[str, str | float]


class Entity(BaseModel):
    type: EntityType
    value: str
    normalised: str


class FraudReportCreate(BaseModel):
    offerId: str = Field("", max_length=100)
    linkedRecordId: str = Field("", max_length=100)
    domain: str = Field("", max_length=200)
    phone: str = Field("", max_length=50)
    paymentId: str = Field("", max_length=200)
    description: str = Field(..., min_length=5, max_length=4000)
    evidenceFiles: list[str] = Field(default_factory=list)


class ReviewEntry(BaseModel):
    id: str
    at: str
    actor: str
    action: str
    note: str


class RightOfReply(BaseModel):
    status: Literal["Not requested", "Requested", "Response recorded"] = "Not requested"
    response: str | None = None
    at: str | None = None


class AppealRecord(BaseModel):
    id: str
    at: str
    by: str
    kind: Literal["Appeal", "Correction"]
    text: str


class FraudReportResponse(BaseModel):
    id: str
    namespace: Namespace = "demo"
    ownerId: str = "demo-user"
    offerId: str
    linkedRecordId: str
    domain: str
    phone: str
    paymentId: str
    description: str
    evidenceFiles: list[str]
    entities: list[Entity]
    status: CaseStatus
    createdAt: str
    updatedAt: str
    reporterRole: str
    history: list[ReviewEntry]
    rightOfReply: RightOfReply
    appeals: list[AppealRecord] = Field(default_factory=list)
    reviewerApproval: bool = False


class ReviewerDecisionRequest(BaseModel):
    action: Literal[
        "start-review",
        "add-note",
        "request-reply",
        "record-reply",
        "dismiss",
        "confirm",
        "record-appeal",
        "record-correction",
    ]
    note: str = Field("", max_length=2000)
    approved: bool = False
    addToBlacklist: bool = False


class BlacklistEntryResponse(BaseModel):
    id: str
    namespace: Namespace = "demo"
    entities: list[Entity]
    caseIds: list[str]
    evidence: str
    status: Literal["Reviewed — confirmed fraud"]
    reviewedAt: str
    reviewer: str


class ReviewerQueueResponse(BaseModel):
    reports: list[FraudReportResponse]
    blacklist: list[BlacklistEntryResponse]


class AuditEventResponse(BaseModel):
    id: str
    namespace: Namespace = "demo"
    ownerId: str = "demo-user"
    at: str
    actor: str
    action: str
    relatedRecord: str
    description: str


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    api: Literal["ok"]
    database: Literal["connected", "unconfigured", "unavailable"]
    databaseDetail: str | None = None
    storageMode: Literal["mongodb", "memory"]
    gemini: Literal["configured", "unconfigured"] = "unconfigured"
    demoEnabled: bool = True
    authBoundary: str


class UserPublic(BaseModel):
    id: str
    email: str
    name: str
    role: DemoRole
    company: str | None = None


class UserRecord(BaseModel):
    id: str
    email: str
    name: str
    role: DemoRole
    company: str | None = None
    passwordHash: str
    createdAt: str


class SessionRecord(BaseModel):
    id: str
    userId: str
    email: str
    name: str
    role: DemoRole
    company: str | None = None
    mode: Literal["registered", "demo"]
    namespace: Namespace
    csrfToken: str
    createdAt: str
    expiresAt: str


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str = Field(..., min_length=5, max_length=200)
    password: str = Field(..., min_length=8, max_length=128)
    name: str = Field(..., min_length=2, max_length=120)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@", 1)[1]:
            raise ValueError("Enter a valid email address.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=200)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalise_email(cls, v: str) -> str:
        return v.strip().lower()


class DemoEntryRequest(BaseModel):
    role: Literal["Candidate", "Company / HR", "Reviewer"]


class AuthSessionResponse(BaseModel):
    authenticated: bool
    mode: AuthMode
    namespace: Namespace | None = None
    user: UserPublic | None = None
    demoEnabled: bool
    csrfToken: str | None = None

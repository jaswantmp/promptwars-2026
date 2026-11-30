// Typed domain models for the OfferGuard AI demo. All data is synthetic.

export type IssuerStatus = "Unverified" | "Pending" | "Confirmed" | "Disputed";
export type RiskLevel = "Low" | "Medium" | "High";
export type Severity = "Info" | "Low" | "Medium" | "High";
export type DemoRole = "Candidate" | "Company / HR" | "Reviewer" | "Recipient Preview";
export const DEMO_ROLES: DemoRole[] = ["Candidate", "Company / HR", "Reviewer", "Recipient Preview"];

export type SampleKey = "genuine" | "tampered" | "fee" | "injection" | "designer";

export type FieldKey =
  | "offerId"
  | "company"
  | "candidate"
  | "role"
  | "fixedPay"
  | "variablePay"
  | "ctc"
  | "joiningDate"
  | "senderDomain";

export type ShareField = Extract<FieldKey, "fixedPay" | "variablePay" | "ctc" | "role" | "company">;

export interface ExtractedFields {
  offerId: string;
  company: string;
  candidate: string;
  role: string;
  fixedPay: number;
  variablePay: number;
  ctc: number;
  joiningDate: string;
  senderDomain: string;
  location: string;
}

export type FindingType =
  | "salary-arithmetic"
  | "fee-request"
  | "prompt-injection"
  | "issuer-mismatch"
  | "potential-duplicate"
  | "exact-match"
  | "domain-mismatch"
  | "blacklist-match"
  | "ai-observation"
  | "consistent";

export type FindingSource =
  | "AI-style analysis (simulated)"
  | "Gemini AI analysis (advisory)"
  | "Rules-based check"
  | "Deterministic comparison"
  | "Blacklist check (simulated)";

export interface Finding {
  id: string;
  type: FindingType;
  title: string;
  severity: Severity;
  source: FindingSource;
  explanation: string;
  evidence: string;
  reference: string;
  nextAction: string;
}

export type ComparisonKind = "Exact file match" | "Potentially related document" | "Mismatch with issuer record";

export interface FieldDiff {
  field: FieldKey;
  reference: string;
  uploaded: string;
}

export interface Comparison {
  relatedRecordId: string;
  kind: ComparisonKind;
  reasons: string[];
  diffs: FieldDiff[];
  againstConfirmed: boolean;
  textSimilarity: number;
}

export interface FieldDecision {
  status: "Confirmed" | "Disputed";
  reason: string | null;
  at: string;
  by: string;
}

export interface IssuerConfirmation {
  issuerName: string;
  confirmedAt: string;
  confirmedFields: Partial<Record<FieldKey, string>>;
  canonical: string;
  demoHash: string;
}

export interface VerificationEvent {
  id: string;
  at: string;
  action: "Verification requested" | "Field confirmed" | "Field disputed" | "Review finalised" | "Mismatch detected";
  actor: string;
  detail: string;
}

export interface UploadMeta {
  name: string;
  type: string;
  size: number;
}

export interface OfferRecord {
  id: string;
  sampleKey: SampleKey;
  label: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedAt: string;
  updatedAt: string;
  uploadedBy: DemoRole;
  senderEmail: string;
  emailText: string;
  documentText: string;
  fingerprint: string;
  companyDomain: string;
  fields: ExtractedFields;
  aiRisk: RiskLevel;
  issuerStatus: IssuerStatus;
  findings: Finding[];
  comparisons: Comparison[];
  fieldDecisions: Partial<Record<FieldKey, FieldDecision>>;
  confirmation: IssuerConfirmation | null;
  verificationHistory: VerificationEvent[];
  demoNote: string | null;
}

export type GrantStatus = "Active" | "Revoked" | "Expired";

export interface ConsentGrant {
  id: string;
  offerRecordId: string;
  fields: ShareField[];
  recipient: string;
  purpose: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export type EntityType = "Domain" | "Phone" | "UPI / payment ID" | "Offer ID" | "Document fingerprint";

export interface Entity {
  type: EntityType;
  value: string;
  normalised: string;
}

export type CaseStatus = "Reported" | "Under review" | "Confirmed fraud" | "Dismissed";

export interface ReviewEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  note: string;
}

export interface AppealRecord {
  id: string;
  at: string;
  by: string;
  kind: "Appeal" | "Correction";
  text: string;
}

export interface RightOfReply {
  status: "Not requested" | "Requested" | "Response recorded";
  response: string | null;
  at: string | null;
}

export interface ReportDraft {
  offerId: string;
  linkedRecordId: string;
  domain: string;
  phone: string;
  paymentId: string;
  description: string;
  evidenceFiles: string[];
}

export interface FraudReport extends ReportDraft {
  id: string;
  entities: Entity[];
  status: CaseStatus;
  createdAt: string;
  updatedAt: string;
  reporterRole: DemoRole;
  history: ReviewEntry[];
  rightOfReply: RightOfReply;
  appeals: AppealRecord[];
  reviewerApproval: boolean;
}

export interface LinkedEvidence {
  reportId: string;
  entityType: EntityType;
  thisValue: string;
  otherValue: string;
  match: "Exact match" | "Normalised match";
}

export interface BlacklistEntry {
  id: string;
  entities: Entity[];
  caseIds: string[];
  evidence: string;
  status: "Reviewed — confirmed fraud";
  reviewedAt: string;
  reviewer: string;
}

export type AuditAction =
  | "Offer uploaded"
  | "Analysis completed"
  | "Duplicate/mismatch detected"
  | "Verification requested"
  | "Issuer field confirmed"
  | "Issuer field disputed"
  | "Issuer review finalised"
  | "Consent granted"
  | "Access revoked"
  | "Fraud report submitted"
  | "Reviewer action recorded"
  | "Blacklist entry added"
  | "Demo reset";

export interface AuditEvent {
  id: string;
  at: string;
  actor: DemoRole | "System";
  action: AuditAction;
  relatedRecord: string;
  description: string;
}

export type NewAuditEvent = Omit<AuditEvent, "id">;

export interface DemoState {
  version: number;
  role: DemoRole;
  seq: number;
  offers: OfferRecord[];
  grants: ConsentGrant[];
  reports: FraudReport[];
  blacklist: BlacklistEntry[];
  audit: AuditEvent[];
  notificationsSeenAt: string;
}

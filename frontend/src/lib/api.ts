// Centralized typed API client for the OfferGuard AI FastAPI backend.
import type {
  AuditAction,
  AuditEvent,
  BlacklistEntry,
  Comparison,
  ConsentGrant,
  DemoRole,
  ExtractedFields,
  FieldDecision,
  FieldKey,
  Finding,
  FraudReport,
  IssuerConfirmation,
  IssuerStatus,
  OfferRecord,
  RiskLevel,
  ShareField,
  VerificationEvent,
} from "./types";

const DEFAULT_API_BASE = "http://127.0.0.1:8000";

export function getApiBaseUrl(): string {
  const envUrl =
    typeof import.meta !== "undefined" && import.meta.env && typeof import.meta.env.VITE_API_BASE_URL === "string"
      ? import.meta.env.VITE_API_BASE_URL
      : "";
  return (envUrl.trim() || DEFAULT_API_BASE).replace(/\/+$/, "");
}

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    const detail =
      body && typeof body === "object" && "detail" in body
        ? typeof (body as { detail: unknown }).detail === "string"
          ? (body as { detail: string }).detail
          : JSON.stringify((body as { detail: unknown }).detail)
        : `Request failed with status ${status}`;
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

export interface ApiHealthResponse {
  status: "ok" | "degraded";
  api: "ok";
  database: "connected" | "unconfigured" | "unavailable";
  databaseDetail: string | null;
  storageMode: "mongodb" | "memory";
  gemini?: "configured" | "unconfigured";
  demoEnabled?: boolean;
  authBoundary: string;
}

export interface ApiAuthUser {
  id: string;
  email: string;
  name: string;
  role: DemoRole;
  company?: string | null;
}

export interface ApiAuthSessionResponse {
  authenticated: boolean;
  mode: "registered" | "demo" | "anonymous";
  namespace: "demo" | "registered" | null;
  user: ApiAuthUser | null;
  demoEnabled: boolean;
  csrfToken: string | null;
}

export interface ApiOfferResponse {
  id: string;
  label: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedAt: string;
  updatedAt: string;
  uploadedBy: string;
  senderEmail: string;
  contentHash: string;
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

export interface ApiAnalyzeRequest {
  offerId?: string | null;
  label: string;
  fileName: string;
  senderEmail: string;
  emailText: string;
  documentText: string;
  fields: ExtractedFields;
}

export interface ApiAnalyzeResponse {
  offer: ApiOfferResponse;
  analysisMethod?: "gemini+deterministic" | "deterministic-only" | "deterministic-fallback";
  geminiModel?: string | null;
  fallbackReason?: string | null;
  integrityNote: string;
  aiDisclaimer: string;
}

export interface ApiVerificationResponse {
  offerId: string;
  issuerStatus: IssuerStatus;
  aiRisk: RiskLevel;
  fieldDecisions: Partial<Record<FieldKey, FieldDecision>>;
  confirmation: IssuerConfirmation | null;
  verificationHistory: VerificationEvent[];
}

export interface ApiShareGrantCreate {
  offerRecordId: string;
  fields: ShareField[];
  recipient: string;
  purpose: string;
  expiresInDays: number;
}

export interface ApiShareGrantResponse {
  id: string;
  offerRecordId: string;
  fields: ShareField[];
  recipient: string;
  purpose: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  status: "Active" | "Revoked" | "Expired";
}

export interface ApiShareGrantPreviewResponse {
  grantId: string;
  recipient: string;
  purpose: string;
  status: "Active" | "Revoked" | "Expired";
  expiresAt: string;
  issuerStatus: IssuerStatus;
  sharedFields: Record<string, string | number>;
}

export interface ApiFraudReportCreate {
  offerId: string;
  linkedRecordId: string;
  domain: string;
  phone: string;
  paymentId: string;
  description: string;
  evidenceFiles: string[];
}

export interface ApiReviewerDecisionRequest {
  action:
    | "start-review"
    | "add-note"
    | "request-reply"
    | "record-reply"
    | "dismiss"
    | "confirm"
    | "record-appeal"
    | "record-correction";
  note?: string;
  approved?: boolean;
  addToBlacklist?: boolean;
}

export interface ApiReviewerQueueResponse {
  reports: FraudReport[];
  blacklist: BlacklistEntry[];
}

interface RequestOptions {
  role?: DemoRole;
  signal?: AbortSignal;
}

let _csrfTokenCache: string | null = null;

export function setClientCsrfToken(token: string | null): void {
  _csrfTokenCache = token;
}

function readCsrfCookie(): string | null {
  if (typeof document === "undefined") return _csrfTokenCache;
  const match = document.cookie.match(/(?:^|;\s*)og_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : _csrfTokenCache;
}

async function request<T>(method: string, path: string, body?: unknown, opts?: RequestOptions): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (opts?.role) headers["X-Demo-Role"] = opts.role;
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const csrf = readCsrfCookie();
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    credentials: "include",
    headers: Object.keys(headers).length ? headers : undefined,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: opts?.signal,
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new ApiError(res.status, errBody);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const apiGet = <T>(path: string, opts?: RequestOptions) => request<T>("GET", path, undefined, opts);
export const apiPost = <T>(path: string, body?: unknown, opts?: RequestOptions) =>
  request<T>("POST", path, body ?? null, opts);
export const apiPut = <T>(path: string, body?: unknown, opts?: RequestOptions) =>
  request<T>("PUT", path, body ?? null, opts);
export const apiPatch = <T>(path: string, body?: unknown, opts?: RequestOptions) =>
  request<T>("PATCH", path, body ?? null, opts);
export const apiDelete = <T>(path: string, opts?: RequestOptions) => request<T>("DELETE", path, undefined, opts);

export const offerGuardApi = {
  health: (signal?: AbortSignal) => apiGet<ApiHealthResponse>("/api/health", { signal }),

  auth: {
    me: (signal?: AbortSignal) => apiGet<ApiAuthSessionResponse>("/api/v1/auth/me", { signal }),
    login: (email: string, password: string) =>
      apiPost<ApiAuthSessionResponse>("/api/v1/auth/login", { email, password }),
    register: (name: string, email: string, password: string) =>
      apiPost<ApiAuthSessionResponse>("/api/v1/auth/register", { name, email, password }),
    enterDemo: (role: "Candidate" | "Company / HR" | "Reviewer") =>
      apiPost<ApiAuthSessionResponse>("/api/v1/auth/demo", { role }),
    logout: () => apiPost<{ status: string }>("/api/v1/auth/logout", {}),
  },

  listOffers: (signal?: AbortSignal) => apiGet<ApiOfferResponse[]>("/api/v1/offers", { signal }),
  getOffer: (offerId: string, signal?: AbortSignal) => apiGet<ApiOfferResponse>(`/api/v1/offers/${encodeURIComponent(offerId)}`, { signal }),
  createOffer: (payload: Omit<ApiAnalyzeRequest, "offerId"> & { fileType?: string; fileSize?: number }, role: DemoRole) =>
    apiPost<ApiOfferResponse>("/api/v1/offers", payload, { role }),
  updateOffer: (offerId: string, payload: { label?: string; senderEmail?: string; demoNote?: string }, role: DemoRole) =>
    apiPatch<ApiOfferResponse>(`/api/v1/offers/${encodeURIComponent(offerId)}`, payload, { role }),

  analyzeOffer: (payload: ApiAnalyzeRequest, role: DemoRole) =>
    apiPost<ApiAnalyzeResponse>("/api/v1/verification/analyze", payload, { role }),
  getVerification: (offerId: string) =>
    apiGet<ApiVerificationResponse>(`/api/v1/verification/${encodeURIComponent(offerId)}`),
  requestVerification: (offerId: string, role: DemoRole) =>
    apiPost<ApiVerificationResponse>(`/api/v1/verification/${encodeURIComponent(offerId)}/request`, {}, { role }),
  decideVerification: (
    offerId: string,
    payload: { field: FieldKey; decision: "Confirmed" | "Disputed"; reason?: string | null; finalise?: boolean },
    role: DemoRole,
  ) =>
    apiPost<ApiVerificationResponse>(`/api/v1/verification/${encodeURIComponent(offerId)}/decide`, payload, { role }),

  createGrant: (payload: ApiShareGrantCreate, role: DemoRole) =>
    apiPost<ApiShareGrantResponse>("/api/v1/sharing/grants", payload, { role }),
  listGrants: (signal?: AbortSignal) => apiGet<ApiShareGrantResponse[]>("/api/v1/sharing/grants", { signal }),
  previewGrant: (grantId: string, signal?: AbortSignal) =>
    apiGet<ApiShareGrantPreviewResponse>(`/api/v1/sharing/grants/${encodeURIComponent(grantId)}/preview`, { signal }),
  revokeGrant: (grantId: string, role: DemoRole) =>
    apiPost<ApiShareGrantResponse>(`/api/v1/sharing/grants/${encodeURIComponent(grantId)}/revoke`, {}, { role }),

  createReport: (payload: ApiFraudReportCreate, role: DemoRole) =>
    apiPost<FraudReport>("/api/v1/reports", payload, { role }),
  listReports: (signal?: AbortSignal) => apiGet<FraudReport[]>("/api/v1/reports", { signal }),
  getReport: (reportId: string, signal?: AbortSignal) =>
    apiGet<FraudReport>(`/api/v1/reports/${encodeURIComponent(reportId)}`, { signal }),

  getReviewerQueue: (role: DemoRole, signal?: AbortSignal) =>
    apiGet<ApiReviewerQueueResponse>("/api/v1/reviewer/queue", { role, signal }),
  decideReport: (reportId: string, payload: ApiReviewerDecisionRequest, role: DemoRole) =>
    apiPost<FraudReport>(`/api/v1/reviewer/${encodeURIComponent(reportId)}/decision`, payload, { role }),

  listActivity: (signal?: AbortSignal) => apiGet<AuditEvent[]>("/api/v1/activity", { signal }),
};

export function mapApiOfferToRecord(o: ApiOfferResponse): OfferRecord {
  return {
    id: o.id,
    sampleKey: "genuine",
    label: o.label,
    fileName: o.fileName,
    fileType: o.fileType,
    fileSize: o.fileSize,
    uploadedAt: o.uploadedAt,
    updatedAt: o.updatedAt,
    uploadedBy: (o.uploadedBy as DemoRole) || "Candidate",
    senderEmail: o.senderEmail,
    emailText: "",
    documentText: "[Stored on backend; original document text is not exposed via public list endpoints]",
    fingerprint: `sha256:${o.contentHash.slice(0, 12)}`,
    companyDomain: o.companyDomain,
    fields: o.fields,
    aiRisk: o.aiRisk,
    issuerStatus: o.issuerStatus,
    findings: o.findings,
    comparisons: o.comparisons,
    fieldDecisions: o.fieldDecisions ?? {},
    confirmation: o.confirmation,
    verificationHistory: o.verificationHistory ?? [],
    demoNote: o.demoNote,
  };
}

export function mapApiGrantToGrant(g: ApiShareGrantResponse): ConsentGrant {
  return {
    id: g.id,
    offerRecordId: g.offerRecordId,
    fields: g.fields,
    recipient: g.recipient,
    purpose: g.purpose,
    createdAt: g.createdAt,
    expiresAt: g.expiresAt,
    revokedAt: g.revokedAt,
  };
}

export function mapApiAuditEvent(e: AuditEvent): AuditEvent {
  return {
    ...e,
    action: e.action as AuditAction,
  };
}

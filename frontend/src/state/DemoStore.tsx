// Central state: syncs with FastAPI backend when reachable, with explicit synthetic DemoStore fallback.
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type Dispatch, type ReactNode } from "react";
import type {
  AuditEvent,
  ConsentGrant,
  DemoRole,
  DemoState,
  FieldDecision,
  FieldKey,
  FraudReport,
  NewAuditEvent,
  OfferRecord,
  ReportDraft,
  SampleKey,
  ShareField,
  UploadMeta,
  VerificationEvent,
} from "@/lib/types";
import { DEMO_ROLES } from "@/lib/types";
import {
  analyseDocument,
  buildConfirmation,
  buildReport,
  confirmationChecks,
  FIELD_LABELS,
  fieldValue,
  issuerNameFor,
  linkReports,
  VERIFIABLE_FIELDS,
} from "@/lib/analysis";
import {
  mapApiAuditEvent,
  mapApiGrantToGrant,
  mapApiOfferToRecord,
  offerGuardApi,
  setClientCsrfToken,
  type ApiAuthSessionResponse,
  type ApiHealthResponse,
} from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { SAMPLES } from "@/lib/samples";
import { buildSeedState, SEQ_START, STATE_VERSION } from "@/lib/seed";

const STORAGE_KEY = "offerguard-demo-state-v1";

export type ReviewKind =
  | "start-review"
  | "add-note"
  | "request-reply"
  | "record-reply"
  | "dismiss"
  | "confirm"
  | "record-appeal"
  | "record-correction";

export type Action =
  | { type: "SET_ROLE"; role: DemoRole }
  | { type: "ADD_OFFER"; record: OfferRecord; events: NewAuditEvent[] }
  | { type: "REQUEST_VERIFICATION"; recordId: string; at: string }
  | { type: "DECIDE_FIELD"; recordId: string; field: FieldKey; decision: "Confirmed" | "Disputed"; reason: string | null; at: string }
  | { type: "CONFIRM_REMAINING"; recordId: string; at: string }
  | { type: "FINALISE_REVIEW"; recordId: string; at: string }
  | { type: "CREATE_GRANT"; grant: ConsentGrant }
  | { type: "REVOKE_GRANT"; grantId: string; at: string }
  | { type: "SUBMIT_REPORT"; report: FraudReport }
  | { type: "REVIEW_ACTION"; reportId: string; kind: ReviewKind; note: string; at: string; approved?: boolean; addToBlacklist?: boolean }
  | { type: "MARK_SEEN"; at: string }
  | { type: "HYDRATE"; state: DemoState }
  | {
      type: "SYNC_BACKEND";
      offers: OfferRecord[];
      grants: ConsentGrant[];
      reports: FraudReport[];
      audit: AuditEvent[];
      blacklist?: DemoState["blacklist"];
    }
  | { type: "RESET"; at: string };

function appendEvents(audit: AuditEvent[], events: NewAuditEvent[]): AuditEvent[] {
  const out = [...audit];
  for (const e of events) out.push({ ...e, id: `EVT-${String(out.length + 1).padStart(4, "0")}` });
  return out;
}

function patchOffer(state: DemoState, id: string, fn: (o: OfferRecord) => OfferRecord): OfferRecord[] {
  return state.offers.map((o) => (o.id === id ? fn(o) : o));
}

function vEvent(o: OfferRecord, at: string, action: VerificationEvent["action"], actor: string, detail: string): VerificationEvent {
  return { id: `${o.id}-V${o.verificationHistory.length + 1}`, at, action, actor, detail };
}

function reducer(state: DemoState, a: Action): DemoState {
  switch (a.type) {
    case "SET_ROLE":
      return { ...state, role: a.role };
    case "HYDRATE":
      return a.state;
    case "SYNC_BACKEND":
      return {
        ...state,
        offers: a.offers,
        grants: a.grants,
        reports: a.reports,
        audit: a.audit,
        blacklist: a.blacklist ?? state.blacklist,
      };
    case "MARK_SEEN":
      return { ...state, notificationsSeenAt: a.at };
    case "ADD_OFFER":
      return { ...state, seq: state.seq + 1, offers: [...state.offers, a.record], audit: appendEvents(state.audit, a.events) };
    case "REQUEST_VERIFICATION": {
      const o = state.offers.find((x) => x.id === a.recordId);
      if (!o || o.issuerStatus !== "Unverified") return state;
      return {
        ...state,
        offers: patchOffer(state, o.id, (x) => ({
          ...x,
          issuerStatus: "Pending",
          updatedAt: a.at,
          verificationHistory: [...x.verificationHistory, vEvent(x, a.at, "Verification requested", state.role, `Verification request sent to ${issuerNameFor(x.fields.company)}.`)],
        })),
        audit: appendEvents(state.audit, [
          { at: a.at, actor: state.role, action: "Verification requested", relatedRecord: o.id, description: `Issuer verification requested for ${o.fields.offerId}.` },
        ]),
      };
    }
    case "DECIDE_FIELD": {
      const o = state.offers.find((x) => x.id === a.recordId);
      if (!o || o.issuerStatus !== "Pending") return state;
      const issuer = issuerNameFor(o.fields.company);
      const decision: FieldDecision = { status: a.decision, reason: a.reason, at: a.at, by: issuer };
      const fieldDecisions = { ...o.fieldDecisions, [a.field]: decision };
      const confirmation = buildConfirmation(o.fields, fieldDecisions, a.at);
      const label = FIELD_LABELS[a.field];
      const detail =
        a.decision === "Confirmed"
          ? `${label} confirmed as “${fieldValue(o.fields, a.field)}”. Demo hash ${confirmation?.demoHash ?? "—"}.`
          : `${label} disputed: ${a.reason ?? "no reason given"}.`;
      return {
        ...state,
        offers: patchOffer(state, o.id, (x) => ({
          ...x,
          fieldDecisions,
          confirmation,
          updatedAt: a.at,
          verificationHistory: [...x.verificationHistory, vEvent(x, a.at, a.decision === "Confirmed" ? "Field confirmed" : "Field disputed", issuer, detail)],
        })),
        audit: appendEvents(state.audit, [
          { at: a.at, actor: "Company / HR", action: a.decision === "Confirmed" ? "Issuer field confirmed" : "Issuer field disputed", relatedRecord: o.id, description: detail },
        ]),
      };
    }
    case "CONFIRM_REMAINING": {
      const o = state.offers.find((x) => x.id === a.recordId);
      if (!o || o.issuerStatus !== "Pending") return state;
      const issuer = issuerNameFor(o.fields.company);
      const remaining = VERIFIABLE_FIELDS.filter((k) => !o.fieldDecisions[k]);
      if (!remaining.length) return state;
      const fieldDecisions = { ...o.fieldDecisions };
      for (const k of remaining) fieldDecisions[k] = { status: "Confirmed", reason: null, at: a.at, by: issuer };
      const confirmation = buildConfirmation(o.fields, fieldDecisions, a.at);
      const detail = `Confirmed ${remaining.map((k) => FIELD_LABELS[k]).join(", ")}. Demo hash ${confirmation?.demoHash ?? "—"}.`;
      return {
        ...state,
        offers: patchOffer(state, o.id, (x) => ({
          ...x,
          fieldDecisions,
          confirmation,
          updatedAt: a.at,
          verificationHistory: [...x.verificationHistory, vEvent(x, a.at, "Field confirmed", issuer, detail)],
        })),
        audit: appendEvents(state.audit, [{ at: a.at, actor: "Company / HR", action: "Issuer field confirmed", relatedRecord: o.id, description: detail }]),
      };
    }
    case "FINALISE_REVIEW": {
      const o = state.offers.find((x) => x.id === a.recordId);
      if (!o || o.issuerStatus !== "Pending" || VERIFIABLE_FIELDS.some((k) => !o.fieldDecisions[k])) return state;
      const disputed = VERIFIABLE_FIELDS.filter((k) => o.fieldDecisions[k]?.status === "Disputed");
      const status = disputed.length ? "Disputed" : "Confirmed";
      const detail = `Issuer status set to ${status}${disputed.length ? ` (disputed: ${disputed.map((k) => FIELD_LABELS[k]).join(", ")})` : ""}.`;
      return {
        ...state,
        offers: patchOffer(state, o.id, (x) => ({
          ...x,
          issuerStatus: status,
          updatedAt: a.at,
          verificationHistory: [...x.verificationHistory, vEvent(x, a.at, "Review finalised", issuerNameFor(x.fields.company), detail)],
        })),
        audit: appendEvents(state.audit, [{ at: a.at, actor: "Company / HR", action: "Issuer review finalised", relatedRecord: o.id, description: detail }]),
      };
    }
    case "CREATE_GRANT":
      return {
        ...state,
        seq: state.seq + 1,
        grants: [...state.grants, a.grant],
        audit: appendEvents(state.audit, [
          {
            at: a.grant.createdAt,
            actor: state.role,
            action: "Consent granted",
            relatedRecord: a.grant.id,
            description: `Shared ${a.grant.fields.map((f) => FIELD_LABELS[f]).join(", ")} from ${a.grant.offerRecordId} with ${a.grant.recipient} for “${a.grant.purpose}”.`,
          },
        ]),
      };
    case "REVOKE_GRANT": {
      const g = state.grants.find((x) => x.id === a.grantId);
      if (!g || g.revokedAt) return state;
      return {
        ...state,
        grants: state.grants.map((x) => (x.id === g.id ? { ...x, revokedAt: a.at } : x)),
        audit: appendEvents(state.audit, [{ at: a.at, actor: state.role, action: "Access revoked", relatedRecord: g.id, description: `Access for ${g.recipient} revoked.` }]),
      };
    }
    case "SUBMIT_REPORT":
      return {
        ...state,
        seq: state.seq + 1,
        reports: [...state.reports, a.report],
        audit: appendEvents(state.audit, [
          {
            at: a.report.createdAt,
            actor: state.role,
            action: "Fraud report submitted",
            relatedRecord: a.report.id,
            description: `Report ${a.report.id} submitted with ${a.report.entities.length} extracted entit${a.report.entities.length === 1 ? "y" : "ies"}; status Reported.`,
          },
        ]),
      };
    case "REVIEW_ACTION": {
      const r = state.reports.find((x) => x.id === a.reportId);
      if (!r) return state;
      const next: FraudReport = { ...r, updatedAt: a.at };
      let text = "";
      let blacklist = state.blacklist;
      const extra: NewAuditEvent[] = [];
      switch (a.kind) {
        case "start-review":
          if (r.status !== "Reported") return state;
          next.status = "Under review";
          text = "Moved Reported → Under review";
          break;
        case "add-note":
          if (!a.note.trim()) return state;
          text = "Reviewer note added";
          break;
        case "request-reply":
          if (r.rightOfReply.status !== "Not requested") return state;
          next.rightOfReply = { status: "Requested", response: null, at: a.at };
          text = "Right of reply requested (simulated)";
          break;
        case "record-reply":
          if (!a.note.trim() || r.rightOfReply.status === "Not requested") return state;
          next.rightOfReply = { status: "Response recorded", response: a.note.trim(), at: a.at };
          text = "Right-of-reply response recorded (simulated)";
          break;
        case "dismiss":
          if (r.status !== "Under review") return state;
          next.status = "Dismissed";
          text = "Moved Under review → Dismissed";
          break;
        case "confirm": {
          if (r.status !== "Under review" || !a.approved) return state;
          const links = linkReports(r, state.reports);
          if (!confirmationChecks(r, links).allMet) return state;
          next.status = "Confirmed fraud";
          next.reviewerApproval = true;
          text = "Moved Under review → Confirmed fraud (reviewer approved)";
          if (a.addToBlacklist) {
            const known = new Set(state.blacklist.flatMap((b) => b.entities.map((e) => `${e.type}:${e.normalised}`)));
            const entities = r.entities.filter(
              (e) => (e.type === "Domain" || e.type === "Phone" || e.type === "UPI / payment ID") && !known.has(`${e.type}:${e.normalised}`),
            );
            if (entities.length) {
              const id = `BL-${String(state.blacklist.length + 1).padStart(4, "0")}`;
              blacklist = [
                ...state.blacklist,
                {
                  id,
                  entities,
                  caseIds: [r.id, ...new Set(links.map((l) => l.reportId))],
                  evidence: a.note.trim() || `Reviewed case ${r.id} with ${new Set(links.map((l) => l.reportId)).size} linked report(s) and ${r.evidenceFiles.length} evidence file(s).`,
                  status: "Reviewed — confirmed fraud",
                  reviewedAt: a.at,
                  reviewer: "Demo Reviewer",
                },
              ];
              extra.push({ at: a.at, actor: "Reviewer", action: "Blacklist entry added", relatedRecord: id, description: `Reviewed entities from ${r.id} added: ${entities.map((e) => e.value).join(", ")}.` });
            }
          }
          break;
        }
        case "record-appeal":
        case "record-correction":
          if (!a.note.trim()) return state;
          next.appeals = [
            ...r.appeals,
            {
              id: `${r.id}-A${r.appeals.length + 1}`,
              at: a.at,
              by: a.kind === "record-appeal" ? "Named party (simulated)" : "Reporter (simulated)",
              kind: a.kind === "record-appeal" ? "Appeal" : "Correction",
              text: a.note.trim(),
            },
          ];
          text = a.kind === "record-appeal" ? "Appeal recorded (simulated)" : "Correction recorded (simulated)";
          break;
      }
      next.history = [...r.history, { id: `${r.id}-H${r.history.length + 1}`, at: a.at, actor: state.role, action: text, note: a.note.trim() }];
      return {
        ...state,
        blacklist,
        reports: state.reports.map((x) => (x.id === r.id ? next : x)),
        audit: appendEvents(state.audit, [
          { at: a.at, actor: state.role, action: "Reviewer action recorded", relatedRecord: r.id, description: `${text}${a.note.trim() ? ` — ${a.note.trim()}` : ""}` },
          ...extra,
        ]),
      };
    }
    case "RESET": {
      const seed = buildSeedState(Date.parse(a.at));
      return {
        ...seed,
        role: "Candidate",
        seq: Math.max(state.seq, SEQ_START),
        audit: appendEvents(state.audit, [
          {
            at: a.at,
            actor: state.role,
            action: "Demo reset",
            relatedRecord: "All demo records",
            description: "Seeded offers, sample results, reports, blacklist and sharing grants restored; demo role reset to Candidate. Earlier audit events were retained (append-only).",
          },
        ]),
      };
    }
  }
}

function isValidState(x: unknown): x is DemoState {
  if (!x || typeof x !== "object") return false;
  const s = x as Partial<DemoState>;
  return (
    s.version === STATE_VERSION &&
    typeof s.seq === "number" &&
    typeof s.notificationsSeenAt === "string" &&
    DEMO_ROLES.includes(s.role as DemoRole) &&
    Array.isArray(s.offers) &&
    Array.isArray(s.grants) &&
    Array.isArray(s.reports) &&
    Array.isArray(s.blacklist) &&
    Array.isArray(s.audit) &&
    s.offers.every((o) => o && typeof o.id === "string" && o.fields && typeof o.fields.ctc === "number" && Array.isArray(o.findings)) &&
    s.reports.every((r) => r && typeof r.id === "string" && Array.isArray(r.entities) && Array.isArray(r.history))
  );
}

type StorageMode = "localStorage" | "memory";
export type DataMode = "connecting" | "backend" | "demo-fallback";

function loadInitial(): { state: DemoState; mode: StorageMode } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidState(parsed)) return { state: parsed, mode: "localStorage" };
    }
    return { state: buildSeedState(Date.now()), mode: "localStorage" };
  } catch {
    return { state: buildSeedState(Date.now()), mode: "memory" };
  }
}

export interface DemoActions {
  analyzeOffer: (input: {
    sampleKey: SampleKey;
    file: UploadMeta | null;
    senderEmail: string;
    emailText: string;
  }) => Promise<OfferRecord>;
  requestVerification: (recordId: string) => Promise<void>;
  decideField: (recordId: string, field: FieldKey, decision: "Confirmed" | "Disputed", reason: string | null) => Promise<void>;
  confirmRemainingAndFinalise: (recordId: string) => Promise<void>;
  createGrant: (input: {
    offerRecordId: string;
    fields: ShareField[];
    recipient: string;
    purpose: string;
    expiresInDays: number;
  }) => Promise<ConsentGrant>;
  revokeGrant: (grantId: string) => Promise<void>;
  submitReport: (draft: ReportDraft) => Promise<FraudReport>;
  reviewerAction: (input: {
    reportId: string;
    kind: ReviewKind;
    note: string;
    approved?: boolean;
    addToBlacklist?: boolean;
  }) => Promise<void>;
}

export interface AuthActions {
  login: (email: string, password: string) => Promise<DemoRole>;
  register: (name: string, email: string, password: string) => Promise<DemoRole>;
  enterDemo: (role: "Candidate" | "Company / HR" | "Reviewer") => Promise<DemoRole>;
  switchDemoRole: (role: DemoRole) => Promise<void>;
  logout: () => Promise<void>;
}

interface DemoCtx {
  state: DemoState;
  dispatch: Dispatch<Action>;
  storageMode: StorageMode;
  dataMode: DataMode;
  backendHealth: ApiHealthResponse | null;
  backendError: string | null;
  isLoading: boolean;
  authSession: ApiAuthSessionResponse | null;
  hasEnteredApp: boolean;
  refreshFromBackend: (roleOverride?: DemoRole) => Promise<void>;
  actions: DemoActions;
  authActions: AuthActions;
}

const DemoContext = createContext<DemoCtx | null>(null);

export function DemoProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(loadInitial);
  const [state, dispatch] = useReducer(reducer, initial.state);
  const [storageMode, setStorageMode] = useState<StorageMode>(initial.mode);
  const [dataMode, setDataMode] = useState<DataMode>("connecting");
  const [backendHealth, setBackendHealth] = useState<ApiHealthResponse | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authSession, setAuthSession] = useState<ApiAuthSessionResponse | null>(null);
  const [hasEnteredApp, setHasEnteredApp] = useState<boolean>(false);

  const hydrateSessionData = useCallback(async (session: ApiAuthSessionResponse) => {
    setClientCsrfToken(session.csrfToken);
    setAuthSession(session);
    const activeRole = session.user?.role ?? "Candidate";
    dispatch({ type: "SET_ROLE", role: activeRole });

    const [offersApi, grantsApi, reportsApi, auditApi] = await Promise.all([
      offerGuardApi.listOffers(),
      offerGuardApi.listGrants(),
      offerGuardApi.listReports(),
      offerGuardApi.listActivity(),
    ]);
    const blacklistApi =
      activeRole === "Reviewer"
        ? (await offerGuardApi.getReviewerQueue("Reviewer")).blacklist
        : [];

    dispatch({
      type: "SYNC_BACKEND",
      offers: offersApi.map(mapApiOfferToRecord),
      grants: grantsApi.map(mapApiGrantToGrant),
      reports: reportsApi,
      audit: auditApi.map(mapApiAuditEvent),
      blacklist: blacklistApi,
    });
    setHasEnteredApp(true);
  }, []);

  const refreshFromBackend = useCallback(async (roleOverride?: DemoRole) => {
    setIsLoading(true);
    try {
      const [health, session] = await Promise.all([offerGuardApi.health(), offerGuardApi.auth.me()]);
      setBackendHealth(health);
      setBackendError(null);
      setDataMode("backend");
      setAuthSession(session);
      setClientCsrfToken(session.csrfToken);

      if (session.mode === "anonymous") {
        setHasEnteredApp(false);
        return;
      }

      if (roleOverride && session.mode === "demo" && roleOverride !== session.user?.role && roleOverride !== "Recipient Preview") {
        const nextSession = await offerGuardApi.auth.enterDemo(roleOverride);
        await hydrateSessionData(nextSession);
        return;
      }

      await hydrateSessionData(session);
    } catch (err) {
      setBackendHealth(null);
      setBackendError(err instanceof Error ? err.message : "Backend unreachable");
      setDataMode("demo-fallback");
    } finally {
      setIsLoading(false);
    }
  }, [hydrateSessionData]);

  useEffect(() => {
    void refreshFromBackend();
  }, [refreshFromBackend]);

  const authActions: AuthActions = useMemo(
    () => ({
      login: async (email, password) => {
        const session = await offerGuardApi.auth.login(email, password);
        queryClient.clear();
        setDataMode("backend");
        await hydrateSessionData(session);
        return session.user?.role ?? "Candidate";
      },
      register: async (name, email, password) => {
        const session = await offerGuardApi.auth.register(name, email, password);
        queryClient.clear();
        setDataMode("backend");
        await hydrateSessionData(session);
        return session.user?.role ?? "Candidate";
      },
      enterDemo: async (role) => {
        if (dataMode === "demo-fallback") {
          dispatch({ type: "SET_ROLE", role });
          setAuthSession({
            authenticated: false,
            mode: "demo",
            namespace: "demo",
            user: { id: "demo-user", email: "demo@offerguard.demo", name: `${role} (Demo)`, role },
            demoEnabled: true,
            csrfToken: null,
          });
          setHasEnteredApp(true);
          return role;
        }
        const session = await offerGuardApi.auth.enterDemo(role);
        queryClient.clear();
        setDataMode("backend");
        await hydrateSessionData(session);
        return session.user?.role ?? role;
      },
      switchDemoRole: async (role) => {
        if (authSession?.mode === "registered") return;
        if (role === "Recipient Preview") {
          dispatch({ type: "SET_ROLE", role });
          return;
        }
        if (dataMode === "demo-fallback") {
          dispatch({ type: "SET_ROLE", role });
          return;
        }
        const session = await offerGuardApi.auth.enterDemo(role);
        await hydrateSessionData(session);
      },
      logout: async () => {
        if (dataMode === "backend") {
          await offerGuardApi.auth.logout().catch(() => undefined);
        }
        setClientCsrfToken(null);
        queryClient.clear();
        setAuthSession({
          authenticated: false,
          mode: "anonymous",
          namespace: null,
          user: null,
          demoEnabled: backendHealth?.demoEnabled ?? true,
          csrfToken: null,
        });
        setHasEnteredApp(false);
      },
    }),
    [authSession?.mode, backendHealth?.demoEnabled, dataMode, hydrateSessionData],
  );

  useEffect(() => {
    if (dataMode !== "demo-fallback") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      setStorageMode("memory");
    }
  }, [state, dataMode]);

  // Keep multiple tabs (e.g. a recipient preview opened in a new tab) in sync in demo-fallback mode.
  useEffect(() => {
    if (dataMode !== "demo-fallback") return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed: unknown = JSON.parse(e.newValue);
        if (isValidState(parsed)) dispatch({ type: "HYDRATE", state: parsed });
      } catch {
        /* ignore malformed storage */
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [dataMode]);

  const actions: DemoActions = useMemo(
    () => ({
      analyzeOffer: async ({ sampleKey, file, senderEmail, emailText }) => {
        if (dataMode === "backend") {
          const tpl = SAMPLES[sampleKey];
          const res = await offerGuardApi.analyzeOffer(
            {
              label: tpl.label,
              fileName: file?.name ?? tpl.fileName,
              senderEmail: senderEmail || tpl.senderEmail,
              emailText: emailText || tpl.emailText,
              documentText: tpl.documentText,
              fields: tpl.fields,
            },
            state.role,
          );
          await refreshFromBackend();
          return mapApiOfferToRecord(res.offer);
        }
        const out = analyseDocument(
          { recordId: nextId("REC", state.seq), sampleKey: file ? "genuine" : sampleKey, at: nowIso(), uploadedBy: state.role, file, senderEmail, emailText },
          { offers: state.offers, blacklist: state.blacklist },
        );
        dispatch({ type: "ADD_OFFER", record: out.record, events: out.events });
        return out.record;
      },

      requestVerification: async (recordId) => {
        if (dataMode === "backend") {
          await offerGuardApi.requestVerification(recordId, state.role);
          await refreshFromBackend();
          return;
        }
        dispatch({ type: "REQUEST_VERIFICATION", recordId, at: nowIso() });
      },

      decideField: async (recordId, field, decision, reason) => {
        if (dataMode === "backend") {
          await offerGuardApi.decideVerification(recordId, { field, decision, reason, finalise: false }, state.role);
          await refreshFromBackend();
          return;
        }
        dispatch({ type: "DECIDE_FIELD", recordId, field, decision, reason, at: nowIso() });
      },

      confirmRemainingAndFinalise: async (recordId) => {
        if (dataMode === "backend") {
          const offer = state.offers.find((o) => o.id === recordId);
          if (!offer) throw new Error(`Offer '${recordId}' not found.`);
          const remaining = VERIFIABLE_FIELDS.filter((k) => !offer.fieldDecisions[k]);
          for (let i = 0; i < remaining.length; i++) {
            const isLast = i === remaining.length - 1;
            await offerGuardApi.decideVerification(
              recordId,
              { field: remaining[i], decision: "Confirmed", reason: null, finalise: isLast },
              state.role,
            );
          }
          if (remaining.length === 0) {
            const lastField = VERIFIABLE_FIELDS[VERIFIABLE_FIELDS.length - 1];
            const existingDecision = offer.fieldDecisions[lastField];
            await offerGuardApi.decideVerification(
              recordId,
              {
                field: lastField,
                decision: existingDecision?.status ?? "Confirmed",
                reason: existingDecision?.reason ?? null,
                finalise: true,
              },
              state.role,
            );
          }
          await refreshFromBackend();
          return;
        }
        const at = nowIso();
        dispatch({ type: "CONFIRM_REMAINING", recordId, at });
        dispatch({ type: "FINALISE_REVIEW", recordId, at });
      },

      createGrant: async (input) => {
        if (dataMode === "backend") {
          const created = await offerGuardApi.createGrant(input, state.role);
          await refreshFromBackend();
          return mapApiGrantToGrant(created);
        }
        const createdAt = nowIso();
        const expiresAt = new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString();
        const grant: ConsentGrant = {
          id: nextId("GR", state.seq),
          offerRecordId: input.offerRecordId,
          fields: input.fields,
          recipient: input.recipient,
          purpose: input.purpose,
          createdAt,
          expiresAt,
          revokedAt: null,
        };
        dispatch({ type: "CREATE_GRANT", grant });
        return grant;
      },

      revokeGrant: async (grantId) => {
        if (dataMode === "backend") {
          await offerGuardApi.revokeGrant(grantId, state.role);
          await refreshFromBackend();
          return;
        }
        dispatch({ type: "REVOKE_GRANT", grantId, at: nowIso() });
      },

      submitReport: async (draft) => {
        if (dataMode === "backend") {
          const created = await offerGuardApi.createReport(draft, state.role);
          await refreshFromBackend();
          return created;
        }
        const report = buildReport(draft, nextId("RPT", state.seq), nowIso(), state.role, state.offers);
        dispatch({ type: "SUBMIT_REPORT", report });
        return report;
      },

      reviewerAction: async ({ reportId, kind, note, approved, addToBlacklist }) => {
        if (dataMode === "backend") {
          await offerGuardApi.decideReport(
            reportId,
            { action: kind, note, approved, addToBlacklist },
            state.role,
          );
          await refreshFromBackend("Reviewer");
          return;
        }
        dispatch({ type: "REVIEW_ACTION", reportId, kind, note, at: nowIso(), approved, addToBlacklist });
      },
    }),
    [dataMode, refreshFromBackend, state.blacklist, state.offers, state.role, state.seq],
  );

  return (
    <DemoContext.Provider
      value={{
        state,
        dispatch,
        storageMode,
        dataMode,
        backendHealth,
        backendError,
        isLoading,
        authSession,
        hasEnteredApp,
        refreshFromBackend,
        actions,
        authActions,
      }}
    >
      {children}
    </DemoContext.Provider>
  );
}

export function useDemo(): DemoCtx {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error("useDemo must be used inside DemoProvider");
  return ctx;
}

export function useNow(intervalMs = 30000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

export const nowIso = () => new Date().toISOString();
export const nextId = (prefix: string, seq: number) => `${prefix}-${seq}`;

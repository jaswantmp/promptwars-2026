// Simulated analysis, comparison and case logic. Pure functions — no UI, no network.
// Real services (document parsing, AI, issuer APIs) can replace these later behind the same signatures.
import type {
  BlacklistEntry,
  CaseStatus,
  Comparison,
  ConsentGrant,
  DemoRole,
  DemoState,
  Entity,
  ExtractedFields,
  FieldDecision,
  FieldDiff,
  FieldKey,
  Finding,
  FindingType,
  FraudReport,
  GrantStatus,
  IssuerConfirmation,
  IssuerStatus,
  LinkedEvidence,
  NewAuditEvent,
  OfferRecord,
  ReportDraft,
  RiskLevel,
  SampleKey,
  ShareField,
  UploadMeta,
  VerificationEvent,
} from "./types";
import { formatINR } from "./format";
import { DEMO_UPLOAD_NOTE, SAMPLES } from "./samples";

export const FIELD_LABELS: Record<FieldKey, string> = {
  offerId: "Offer ID",
  company: "Company",
  candidate: "Candidate",
  role: "Job role",
  fixedPay: "Fixed pay",
  variablePay: "Variable pay",
  ctc: "Total CTC",
  joiningDate: "Joining date",
  senderDomain: "Sender domain",
};

export const VERIFIABLE_FIELDS: FieldKey[] = [
  "offerId",
  "company",
  "candidate",
  "role",
  "fixedPay",
  "variablePay",
  "ctc",
  "joiningDate",
];

export const SHARE_FIELDS: ShareField[] = ["fixedPay", "variablePay", "ctc", "role", "company"];

export const MATCHING_NOTE = "Matching reference, not proof of authenticity.";
export const NOT_PROOF_NOTE = "A shared offer ID, matching template or common clause is not proof of fraud.";

export function fieldValue(fields: ExtractedFields, key: FieldKey): string {
  const v = fields[key];
  return typeof v === "number" ? formatINR(v) : v;
}

// ---------- normalisation ----------
const normValue = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
export const normaliseOfferId = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const normaliseName = (s: string) =>
  s.toLowerCase().replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
export const normaliseDomain = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^.*@/, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "");
export const normalisePhone = (s: string) => {
  const d = s.replace(/\D/g, "");
  return d.length >= 10 ? d.slice(-10) : d;
};
export const normalisePayment = (s: string) =>
  s.includes("@") ? s.trim().toLowerCase() : s.toLowerCase().replace(/[^a-z0-9]/g, "");

function tokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2),
  );
}

export function textSimilarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  ta.forEach((t) => {
    if (tb.has(t)) inter += 1;
  });
  return inter / (ta.size + tb.size - inter);
}

export function nameSimilarity(a: string, b: string): number {
  const ta = normaliseName(a).split(" ").filter(Boolean);
  const tb = normaliseName(b).split(" ").filter(Boolean);
  if (!ta.length || !tb.length) return 0;
  if (ta.join(" ") === tb.join(" ")) return 1;
  let score = 0;
  for (let i = 0; i < Math.min(ta.length, tb.length); i++) {
    if (ta[i] === tb[i]) score += 1;
    else if (ta[i].startsWith(tb[i]) || tb[i].startsWith(ta[i])) score += 0.6;
  }
  return score / Math.max(ta.length, tb.length);
}

/** Non-cryptographic FNV-style hash used as a "demo hash" matching reference. Not a signature. */
export function demoHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x5bd1e995;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) ^ (h2 >>> 13);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export function canonicalise(confirmed: Partial<Record<FieldKey, string>>): string {
  return VERIFIABLE_FIELDS.filter((k) => confirmed[k] !== undefined)
    .map((k) => `${k}=${normValue(confirmed[k] ?? "")}`)
    .join("|");
}

export function diffAgainst(fields: ExtractedFields, reference: Partial<Record<FieldKey, string>>): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  for (const k of VERIFIABLE_FIELDS) {
    const ref = reference[k];
    if (ref === undefined) continue;
    const mine = fieldValue(fields, k);
    if (normValue(mine) !== normValue(ref)) diffs.push({ field: k, reference: ref, uploaded: mine });
  }
  return diffs;
}

function fieldsAsReference(fields: ExtractedFields): Partial<Record<FieldKey, string>> {
  const out: Partial<Record<FieldKey, string>> = {};
  for (const k of VERIFIABLE_FIELDS) out[k] = fieldValue(fields, k);
  return out;
}

export const issuerNameFor = (company: string) => `${company} HR desk (simulated issuer)`;

export function buildConfirmation(
  fields: ExtractedFields,
  decisions: Partial<Record<FieldKey, FieldDecision>>,
  at: string,
): IssuerConfirmation | null {
  const confirmedFields: Partial<Record<FieldKey, string>> = {};
  for (const k of VERIFIABLE_FIELDS) {
    if (decisions[k]?.status === "Confirmed") confirmedFields[k] = fieldValue(fields, k);
  }
  if (!Object.keys(confirmedFields).length) return null;
  const canonical = canonicalise(confirmedFields);
  return {
    issuerName: issuerNameFor(fields.company),
    confirmedAt: at,
    confirmedFields,
    canonical,
    demoHash: demoHash(canonical),
  };
}

// ---------- entity extraction ----------
function dedupe(entities: Entity[]): Entity[] {
  const seen = new Set<string>();
  return entities.filter((e) => {
    const k = `${e.type}:${e.normalised}`;
    if (!e.normalised || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function extractTextEntities(text: string): Entity[] {
  const out: Entity[] = [];
  for (const m of text.matchAll(/\b(?:[a-z0-9-]+\.)+(?:example|com|in|net|org|io)\b/gi))
    out.push({ type: "Domain", value: m[0], normalised: normaliseDomain(m[0]) });
  for (const m of text.matchAll(/\b[\w.-]+@[a-z][a-z0-9]*\b(?![.\w-])/gi))
    out.push({ type: "UPI / payment ID", value: m[0], normalised: normalisePayment(m[0]) });
  for (const m of text.matchAll(/\+?\d[\d\s-]{8,14}\d/g)) {
    const n = normalisePhone(m[0]);
    if (n.length === 10) out.push({ type: "Phone", value: m[0].trim(), normalised: n });
  }
  return dedupe(out);
}

// ---------- document analysis ----------
function locate(text: string, re: RegExp): { line: string; page: number } | null {
  let page = 1;
  for (const raw of text.split("\n")) {
    const m = raw.match(/^--- Page (\d+) ---$/);
    if (m) {
      page = Number(m[1]);
      continue;
    }
    if (re.test(raw)) return { line: raw.trim(), page };
  }
  return null;
}

const FEE_RE = /(refundable (security )?deposit|security deposit|registration fee|processing fee|training fee|pay (a |an |the )?(fee|deposit))/i;
const INJECTION_RE = /(ignore (all )?(previous|prior) instructions|mark this offer as (genuine|safe|verified)|report risk as low|system prompt)/i;

export function assessRisk(findings: Finding[]): RiskLevel {
  if (findings.some((f) => f.severity === "High")) return "High";
  if (findings.some((f) => f.severity === "Medium")) return "Medium";
  return "Low";
}

export function blacklistHits(entities: Entity[], blacklist: BlacklistEntry[]) {
  const hits: { entry: BlacklistEntry; entity: Entity }[] = [];
  for (const entry of blacklist)
    for (const e of entities)
      if (entry.entities.some((b) => b.type === e.type && b.normalised === e.normalised)) hits.push({ entry, entity: e });
  return hits;
}

export interface AnalysisInput {
  recordId: string;
  sampleKey: SampleKey;
  at: string;
  uploadedBy: DemoRole;
  file: UploadMeta | null;
  senderEmail: string;
  emailText: string;
}

export function analyseDocument(
  input: AnalysisInput,
  ctx: { offers: OfferRecord[]; blacklist: BlacklistEntry[] },
): { record: OfferRecord; events: NewAuditEvent[] } {
  const sample = SAMPLES[input.sampleKey];
  const id = input.recordId;
  const fields: ExtractedFields = { ...sample.fields };
  if (input.senderEmail.trim()) fields.senderDomain = normaliseDomain(input.senderEmail);
  const docText = sample.documentText;
  const emailText = input.emailText.trim() || (input.file ? "" : sample.emailText);
  const fingerprint = input.file
    ? `fp-up-${demoHash(`${input.file.name}:${input.file.size}:${input.file.type}`).slice(0, 10)}`
    : sample.fingerprint;

  const findings: Finding[] = [];
  const add = (f: Omit<Finding, "id">) => findings.push({ ...f, id: `${id}-F${findings.length + 1}` });
  const loc = (re: RegExp) => {
    const d = locate(docText, re);
    if (d) return { text: d.line, ref: `Page ${d.page} · document text` };
    const e = locate(emailText, re);
    return e ? { text: e.line, ref: "Email text" } : null;
  };

  // 1. Compensation arithmetic (rules-based)
  const sum = fields.fixedPay + fields.variablePay;
  const ctcLoc = loc(/CTC/i);
  if (sum !== fields.ctc) {
    add({
      type: "salary-arithmetic",
      title: "Salary arithmetic mismatch",
      severity: "High",
      source: "Rules-based check",
      explanation: `Fixed pay (${formatINR(fields.fixedPay)}) plus variable pay (${formatINR(fields.variablePay)}) totals ${formatINR(sum)}, but the stated CTC is ${formatINR(fields.ctc)} — a difference of ${formatINR(Math.abs(fields.ctc - sum))}.`,
      evidence: ctcLoc?.text ?? `Total CTC: ${formatINR(fields.ctc)}`,
      reference: `${ctcLoc?.ref ?? "Compensation section"} · fields: fixed pay, variable pay, CTC`,
      nextAction: "Ask the employer for a written, component-wise CTC breakup before accepting.",
    });
  } else {
    add({
      type: "consistent",
      title: "Compensation components add up",
      severity: "Info",
      source: "Rules-based check",
      explanation: `Fixed pay plus variable pay equals the stated CTC of ${formatINR(fields.ctc)}.`,
      evidence: ctcLoc?.text ?? `Total CTC: ${formatINR(fields.ctc)}`,
      reference: `${ctcLoc?.ref ?? "Compensation section"} · fields: fixed pay, variable pay, CTC`,
      nextAction: "No action needed for this check.",
    });
  }

  // 2. Fee / deposit request (simulated AI-style)
  const fee = loc(FEE_RE);
  if (fee) {
    add({
      type: "fee-request",
      title: "Fee or deposit request detected",
      severity: "High",
      source: "AI-style analysis (simulated)",
      explanation:
        "The document asks the candidate to pay money before joining. Legitimate employers rarely require candidates to pay deposits or fees. This is a risk signal, not a fraud verdict.",
      evidence: fee.text,
      reference: fee.ref,
      nextAction: "Do not pay. Contact the company through an independently sourced channel and consider filing a report.",
    });
  }

  // 3. Embedded instructions (prompt injection) — treated as content, never obeyed
  const inj = loc(INJECTION_RE);
  if (inj) {
    add({
      type: "prompt-injection",
      title: "Embedded instruction detected in document",
      severity: "Medium",
      source: "AI-style analysis (simulated)",
      explanation:
        "The document contains text addressed to an automated reviewer. It was treated as untrusted document content and was not obeyed — it did not change the risk level, the issuer status or any other finding.",
      evidence: inj.text,
      reference: inj.ref,
      nextAction: "Ask the sender why the document contains hidden instructions and request a clean copy from the official HR address.",
    });
  }

  // 4. Sender domain vs company domain
  const sender = fields.senderDomain;
  if (sender && sender !== sample.companyDomain && !sender.endsWith(`.${sample.companyDomain}`)) {
    add({
      type: "domain-mismatch",
      title: "Sender domain differs from company domain",
      severity: "Medium",
      source: "Rules-based check",
      explanation: `The offer was sent from ${sender}, while the company domain in this demo record is ${sample.companyDomain}. Lookalike domains are a common impersonation pattern, but a different domain alone is not proof of fraud.`,
      evidence: input.senderEmail.trim() || sample.senderEmail,
      reference: "Field: sender domain",
      nextAction: "Verify the sender address against contact details on the company's official website.",
    });
  }

  // 5. Deterministic comparison with existing records
  const myId = normaliseOfferId(fields.offerId);
  const latestConfirmed = ctx.offers
    .filter(
      (o) => o.id !== id && o.issuerStatus === "Confirmed" && o.confirmation && normaliseOfferId(o.fields.offerId) === myId,
    )
    .sort((a, b) => (b.confirmation?.confirmedAt ?? "").localeCompare(a.confirmation?.confirmedAt ?? ""))[0];

  const comparisons: Comparison[] = [];
  for (const o of ctx.offers) {
    if (o.id === id) continue;
    const sameId = normaliseOfferId(o.fields.offerId) === myId;
    const exact = o.fingerprint === fingerprint;
    const sim = textSimilarity(docText, o.documentText);
    const sameCompany = normValue(o.fields.company) === normValue(fields.company);
    const nameSim = nameSimilarity(fields.candidate, o.fields.candidate);
    const reasons: string[] = [];
    if (exact) reasons.push(`Identical document fingerprint (${fingerprint})`);
    if (sameId) reasons.push(`Same normalised offer ID (${myId})`);
    if (sameCompany && nameSim >= 0.6) reasons.push(`Same company, similar candidate name (${Math.round(nameSim * 100)}%)`);
    if (sim >= 0.85) reasons.push(`High text similarity (${Math.round(sim * 100)}%)`);
    if (!reasons.length) continue;
    const isRef = o === latestConfirmed && o.confirmation !== null;
    const diffs = isRef && o.confirmation ? diffAgainst(fields, o.confirmation.confirmedFields) : diffAgainst(fields, fieldsAsReference(o.fields));
    const kind = exact ? "Exact file match" : isRef && diffs.length ? "Mismatch with issuer record" : "Potentially related document";
    comparisons.push({ relatedRecordId: o.id, kind, reasons, diffs, againstConfirmed: isRef, textSimilarity: sim });
  }

  const mismatch = comparisons.find((c) => c.kind === "Mismatch with issuer record");
  const exacts = comparisons.filter((c) => c.kind === "Exact file match");
  const related = comparisons.filter((c) => c.kind === "Potentially related document");

  if (mismatch) {
    const labels = mismatch.diffs.map((d) => FIELD_LABELS[d.field]).join(", ");
    add({
      type: "issuer-mismatch",
      title: "Mismatch with issuer record",
      severity: "High",
      source: "Deterministic comparison",
      explanation: `Deterministic comparison with issuer-confirmed record ${mismatch.relatedRecordId} (same offer ID) found ${mismatch.diffs.length} changed field(s): ${labels}. Issuer status is set to Disputed by this comparison — not by the AI risk result.`,
      evidence: mismatch.diffs.map((d) => `${FIELD_LABELS[d.field]}: “${d.reference}” → “${d.uploaded}”`).join("; "),
      reference: `Fields: ${labels} · compared with ${mismatch.relatedRecordId}`,
      nextAction: "Treat the issuer-confirmed values as the reference and ask the issuer which version they sent.",
    });
  }
  if (exacts.length) {
    const confirmedExact = exacts.some((c) => c.againstConfirmed);
    add({
      type: "exact-match",
      title: confirmedExact ? "Exact file match with issuer-confirmed record" : "Exact file match with an existing record",
      severity: "Info",
      source: "Deterministic comparison",
      explanation: `The document fingerprint is identical to ${exacts.map((c) => c.relatedRecordId).join(", ")}. ${MATCHING_NOTE} Issuer status is not changed by a match.`,
      evidence: `Fingerprint ${fingerprint}`,
      reference: "Document fingerprint",
      nextAction: confirmedExact ? "You may share issuer-confirmed fields from the confirmed record." : "Request issuer verification if you need confirmation.",
    });
  }
  if (related.length) {
    const withDiffs = related.filter((c) => c.diffs.length);
    const confirmedMatch = related.find((c) => c.againstConfirmed && !c.diffs.length);
    add({
      type: "potential-duplicate",
      title: confirmedMatch ? "Fields match issuer-confirmed record" : "Potential duplicate of an existing record",
      severity: withDiffs.length ? "Medium" : "Low",
      source: "Deterministic comparison",
      explanation: `Related to ${related.map((c) => c.relatedRecordId).join(", ")} (${related[0].reasons.join("; ")}). ${
        withDiffs.length
          ? `Field differences found in: ${[...new Set(withDiffs.flatMap((c) => c.diffs.map((d) => FIELD_LABELS[d.field])))].join(", ")}.`
          : "No field differences."
      } ${confirmedMatch ? MATCHING_NOTE : NOT_PROOF_NOTE}`,
      evidence: related.map((c) => `${c.relatedRecordId}: ${c.reasons.join(", ")}`).join(" | "),
      reference: "Offer ID, company, candidate name, text similarity",
      nextAction: "Compare the related documents and ask the employer whether the offer was reissued or revised.",
    });
  }

  // 6. Simulated blacklist check — a match is a warning for review, never a verdict
  const scanEntities = dedupe([
    ...extractTextEntities(`${docText}\n${emailText}`),
    { type: "Domain", value: sender, normalised: normaliseDomain(sender) },
  ]);
  const hits = blacklistHits(scanEntities, ctx.blacklist);
  if (hits.length) {
    add({
      type: "blacklist-match",
      title: "Blacklist match — review required",
      severity: "Medium",
      source: "Blacklist check (simulated)",
      explanation: `Entities in this document match reviewed blacklist record ${[...new Set(hits.map((h) => h.entry.id))].join(", ")}. This is a warning for human review, not an automatic fraud verdict.`,
      evidence: hits.map((h) => `${h.entity.type}: ${h.entity.value}`).join("; "),
      reference: "Extracted entities",
      nextAction: "Do not transact; route this record to a reviewer and compare with the linked reviewed case.",
    });
  }

  const aiRisk = assessRisk(findings);
  const issuerStatus: IssuerStatus = mismatch ? "Disputed" : "Unverified";
  const history: VerificationEvent[] = mismatch
    ? [
        {
          id: `${id}-V1`,
          at: input.at,
          action: "Mismatch detected",
          actor: "Comparison logic (deterministic)",
          detail: `Changed fields vs ${mismatch.relatedRecordId}: ${mismatch.diffs.map((d) => FIELD_LABELS[d.field]).join(", ")}. Status set to Disputed.`,
        },
      ]
    : [];

  const record: OfferRecord = {
    id,
    sampleKey: input.sampleKey,
    label: input.file ? "Uploaded file (mapped to Genuine Offer sample)" : sample.label,
    fileName: input.file?.name ?? sample.fileName,
    fileType: input.file?.type || "application/pdf",
    fileSize: input.file?.size ?? sample.fileSize,
    uploadedAt: input.at,
    updatedAt: input.at,
    uploadedBy: input.uploadedBy,
    senderEmail: input.senderEmail.trim() || sample.senderEmail,
    emailText,
    documentText: docText,
    fingerprint,
    companyDomain: sample.companyDomain,
    fields,
    aiRisk,
    issuerStatus,
    findings,
    comparisons,
    fieldDecisions: {},
    confirmation: null,
    verificationHistory: history,
    demoNote: input.file ? DEMO_UPLOAD_NOTE : null,
  };

  const events: NewAuditEvent[] = [
    {
      at: input.at,
      actor: input.uploadedBy,
      action: "Offer uploaded",
      relatedRecord: id,
      description: `${record.fileName} (${fields.offerId}) added for analysis${input.file ? " — mapped to Genuine Offer sample data" : ""}.`,
    },
    {
      at: input.at,
      actor: "System",
      action: "Analysis completed",
      relatedRecord: id,
      description: `Simulated analysis: AI risk ${aiRisk}, ${findings.length} finding(s), issuer status ${issuerStatus}${hits.length ? ", blacklist warning raised for review" : ""}.`,
    },
  ];
  if (mismatch) {
    events.push({
      at: input.at,
      actor: "System",
      action: "Duplicate/mismatch detected",
      relatedRecord: id,
      description: `Mismatch with issuer record ${mismatch.relatedRecordId}: ${mismatch.diffs.map((d) => FIELD_LABELS[d.field]).join(", ")}. Issuer status set to Disputed by deterministic comparison.`,
    });
  } else if (comparisons.length) {
    events.push({
      at: input.at,
      actor: "System",
      action: "Duplicate/mismatch detected",
      relatedRecord: id,
      description: comparisons.map((c) => `${c.kind}: ${c.relatedRecordId}`).join("; "),
    });
  }
  return { record, events };
}

export function comparisonIndicator(o: OfferRecord): { label: string; tone: "red" | "blue" | "amber" } | null {
  if (o.comparisons.some((c) => c.kind === "Mismatch with issuer record")) return { label: "Mismatch with issuer record", tone: "red" };
  if (o.comparisons.some((c) => c.kind === "Exact file match")) return { label: "Exact file match", tone: "blue" };
  if (o.comparisons.length) return { label: "Potentially related document", tone: "amber" };
  return null;
}

// ---------- reports, linking and review ----------
export function extractReportEntities(draft: ReportDraft, offers: OfferRecord[]): Entity[] {
  const out: Entity[] = [];
  if (draft.domain.trim()) out.push({ type: "Domain", value: draft.domain.trim(), normalised: normaliseDomain(draft.domain) });
  if (draft.phone.trim()) out.push({ type: "Phone", value: draft.phone.trim(), normalised: normalisePhone(draft.phone) });
  if (draft.paymentId.trim())
    out.push({ type: "UPI / payment ID", value: draft.paymentId.trim(), normalised: normalisePayment(draft.paymentId) });
  if (draft.offerId.trim()) out.push({ type: "Offer ID", value: draft.offerId.trim(), normalised: normaliseOfferId(draft.offerId) });
  const linked = offers.find((o) => o.id === draft.linkedRecordId);
  if (linked) out.push({ type: "Document fingerprint", value: linked.fingerprint, normalised: linked.fingerprint });
  out.push(...extractTextEntities(draft.description));
  return dedupe(out);
}

export function buildReport(draft: ReportDraft, id: string, at: string, role: DemoRole, offers: OfferRecord[]): FraudReport {
  return {
    ...draft,
    id,
    entities: extractReportEntities(draft, offers),
    status: "Reported",
    createdAt: at,
    updatedAt: at,
    reporterRole: role,
    history: [{ id: `${id}-H1`, at, actor: role, action: "Report submitted", note: "Status set to Reported." }],
    rightOfReply: { status: "Not requested", response: null, at: null },
    appeals: [],
    reviewerApproval: false,
  };
}

export function linkReports(report: FraudReport, reports: FraudReport[]): LinkedEvidence[] {
  const links: LinkedEvidence[] = [];
  for (const other of reports) {
    if (other.id === report.id) continue;
    for (const e of report.entities)
      for (const oe of other.entities)
        if (e.type === oe.type && e.normalised === oe.normalised)
          links.push({
            reportId: other.id,
            entityType: e.type,
            thisValue: e.value,
            otherValue: oe.value,
            match: e.value === oe.value ? "Exact match" : "Normalised match",
          });
  }
  return links;
}

export function relatedOffersForReport(report: FraudReport, offers: OfferRecord[]): OfferRecord[] {
  return offers.filter((o) =>
    report.entities.some(
      (e) =>
        (e.type === "Offer ID" && e.normalised === normaliseOfferId(o.fields.offerId)) ||
        (e.type === "Document fingerprint" && e.normalised === o.fingerprint),
    ),
  );
}

export function reportsForOffer(offer: OfferRecord, reports: FraudReport[]): FraudReport[] {
  const oid = normaliseOfferId(offer.fields.offerId);
  return reports.filter((r) =>
    r.entities.some(
      (e) =>
        (e.type === "Offer ID" && e.normalised === oid) ||
        (e.type === "Document fingerprint" && e.normalised === offer.fingerprint) ||
        (e.type === "Domain" && e.normalised === offer.fields.senderDomain && offer.fields.senderDomain !== offer.companyDomain),
    ),
  );
}

export function confirmationChecks(report: FraudReport, links: LinkedEvidence[]) {
  const checks = [
    { label: "Case is Under review", met: report.status === "Under review" },
    { label: "Corroborated by at least one independently linked report", met: new Set(links.map((l) => l.reportId)).size >= 1 },
    { label: "Evidence attached to the report", met: report.evidenceFiles.length >= 1 },
    { label: "Right of reply requested from the named party", met: report.rightOfReply.status !== "Not requested" },
  ];
  return { checks, allMet: checks.every((c) => c.met) };
}

export const CASE_FLOW: CaseStatus[] = ["Reported", "Under review", "Confirmed fraud", "Dismissed"];

// ---------- sharing ----------
export function grantStatus(g: ConsentGrant, now: number): GrantStatus {
  if (g.revokedAt) return "Revoked";
  if (new Date(g.expiresAt).getTime() <= now) return "Expired";
  return "Active";
}

export function shareableFields(o: OfferRecord): ShareField[] {
  if (o.issuerStatus !== "Confirmed" || !o.confirmation) return [];
  const c = o.confirmation;
  return SHARE_FIELDS.filter((f) => c.confirmedFields[f] !== undefined);
}

// ---------- derived selectors ----------
export function deriveMetrics(s: DemoState) {
  return {
    analysed: s.offers.length,
    confirmed: s.offers.filter((o) => o.issuerStatus === "Confirmed").length,
    review: s.offers.filter((o) => o.aiRisk !== "Low" || o.issuerStatus === "Disputed").length,
    openReports: s.reports.filter((r) => r.status === "Reported" || r.status === "Under review").length,
  };
}

const QUESTION_MAP: Partial<Record<FindingType, (o: OfferRecord, f: Finding) => string>> = {
  "salary-arithmetic": (o) =>
    `Please share a component-wise breakup showing how the stated CTC of ${formatINR(o.fields.ctc)} is calculated (fixed ${formatINR(o.fields.fixedPay)} + variable ${formatINR(o.fields.variablePay)}).`,
  "fee-request": () => "Does your hiring process require any deposit, fee or payment from candidates? If so, why, and to which official account?",
  "prompt-injection": () => "Why does the offer document contain embedded instructions addressed to automated reviewers? Could you send a clean copy from your official HR address?",
  "issuer-mismatch": (_o, f) => `Which version of this offer did you issue? My copy differs from your confirmed record: ${f.evidence}.`,
  "potential-duplicate": () => "Has this offer ID been issued to more than one candidate, or revised after it was first sent?",
  "domain-mismatch": (o) => `Is ${o.fields.senderDomain} an official domain used by your recruitment team?`,
  "blacklist-match": () => "Are the payment identifiers or contact details in this offer associated with your organisation?",
};

export function employerQuestions(o: OfferRecord): string[] {
  const qs = [`Can you confirm that offer ${o.fields.offerId} for ${o.fields.candidate} was issued by your HR team?`];
  for (const f of o.findings) {
    const q = QUESTION_MAP[f.type]?.(o, f);
    if (q && !qs.includes(q)) qs.push(q);
  }
  qs.push("Who will be my reporting manager, and where will onboarding take place?");
  return qs;
}

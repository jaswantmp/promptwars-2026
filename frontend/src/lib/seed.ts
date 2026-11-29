// Builds the synthetic seed state by running the same analysis logic used by the UI.
import type {
  BlacklistEntry,
  ConsentGrant,
  DemoState,
  FieldDecision,
  FieldKey,
  FraudReport,
  NewAuditEvent,
  OfferRecord,
  SampleKey,
  DemoRole,
} from "./types";
import { analyseDocument, buildConfirmation, buildReport, FIELD_LABELS, issuerNameFor, VERIFIABLE_FIELDS } from "./analysis";

export const STATE_VERSION = 1;
export const SEQ_START = 1100;

const HOUR = 3600000;
const DAY = 24 * HOUR;

export function buildSeedState(nowMs: number): DemoState {
  const iso = (offset: number) => new Date(nowMs + offset).toISOString();
  const events: NewAuditEvent[] = [];
  const blacklist: BlacklistEntry[] = [
    {
      id: "BL-0001",
      entities: [
        { type: "UPI / payment ID", value: "bluepebble.hr@okdemo", normalised: "bluepebble.hr@okdemo" },
        { type: "Domain", value: "bluepebble-careers.example", normalised: "bluepebble-careers.example" },
        { type: "Phone", value: "+91 90000 11122", normalised: "9000011122" },
      ],
      caseIds: ["RPT-2001", "RPT-2002"],
      evidence:
        "Reviewed case RPT-2001: linked synthetic report RPT-2002 shares the UPI ID and phone (normalised match); deposit-request screenshots attached; right of reply requested from the named party with no response in the review window.",
      status: "Reviewed — confirmed fraud",
      reviewedAt: iso(-10 * DAY),
      reviewer: "Demo Reviewer",
    },
  ];

  const offers: OfferRecord[] = [];
  const analyse = (id: string, key: SampleKey, at: string, by: DemoRole, patch: Partial<OfferRecord> = {}) => {
    const { record, events: ev } = analyseDocument(
      { recordId: id, sampleKey: key, at, uploadedBy: by, file: null, senderEmail: "", emailText: "" },
      { offers, blacklist },
    );
    const rec = { ...record, ...patch };
    ev.forEach((e) => events.push({ ...e, description: e.description.replace(record.fileName, rec.fileName) }));
    offers.push(rec);
    return rec;
  };
  const request = (rec: OfferRecord, at: string) => {
    rec.issuerStatus = "Pending";
    rec.updatedAt = at;
    rec.verificationHistory.push({
      id: `${rec.id}-V${rec.verificationHistory.length + 1}`,
      at,
      action: "Verification requested",
      actor: "Candidate",
      detail: `Verification request sent to ${issuerNameFor(rec.fields.company)}.`,
    });
    events.push({ at, actor: "Candidate", action: "Verification requested", relatedRecord: rec.id, description: `Issuer verification requested for ${rec.fields.offerId}.` });
  };

  // B. Confirmed original (issuer-side copy)
  const b = analyse("REC-1000", "genuine", iso(-9 * DAY), "Company / HR", {
    label: "Confirmed original",
    fileName: "NS-DEMO-1042_issuer_original.pdf",
  });
  request(b, iso(-9 * DAY + HOUR));
  const confirmedAt = iso(-8 * DAY);
  const issuer = issuerNameFor(b.fields.company);
  const decisions: Partial<Record<FieldKey, FieldDecision>> = {};
  for (const k of VERIFIABLE_FIELDS) decisions[k] = { status: "Confirmed", reason: null, at: confirmedAt, by: issuer };
  b.fieldDecisions = decisions;
  b.confirmation = buildConfirmation(b.fields, decisions, confirmedAt);
  b.issuerStatus = "Confirmed";
  b.updatedAt = confirmedAt;
  b.verificationHistory.push(
    {
      id: "REC-1000-V2",
      at: confirmedAt,
      action: "Field confirmed",
      actor: issuer,
      detail: `All ${VERIFIABLE_FIELDS.length} fields confirmed: ${VERIFIABLE_FIELDS.map((k) => FIELD_LABELS[k]).join(", ")}.`,
    },
    { id: "REC-1000-V3", at: confirmedAt, action: "Review finalised", actor: issuer, detail: `Issuer status set to Confirmed. Demo hash ${b.confirmation?.demoHash}.` },
  );
  events.push(
    { at: confirmedAt, actor: "Company / HR", action: "Issuer field confirmed", relatedRecord: b.id, description: `All fields confirmed by ${issuer}. Demo hash ${b.confirmation?.demoHash}.` },
    { at: confirmedAt, actor: "Company / HR", action: "Issuer review finalised", relatedRecord: b.id, description: "Issuer status set to Confirmed." },
  );

  // Pending verification request
  const f = analyse("REC-1005", "designer", iso(-6 * DAY), "Candidate", { label: "Awaiting issuer verification" });
  request(f, iso(-6 * DAY + 2 * HOUR));

  // A. Genuine offer (candidate copy) — exact match, remains Unverified
  analyse("REC-1001", "genuine", iso(-5 * DAY), "Candidate", { label: "Genuine offer (candidate copy)" });
  // C. Tampered copy — deterministic mismatch → Disputed
  analyse("REC-1002", "tampered", iso(-3 * DAY), "Candidate", { label: "Tampered copy" });
  // D. Fee-request offer
  analyse("REC-1003", "fee", iso(-2 * DAY), "Candidate", { label: "Fee-request offer" });
  // E. Prompt-injection offer
  analyse("REC-1004", "injection", iso(-1 * DAY), "Candidate", { label: "Prompt-injection offer" });

  // Sharing grants on the confirmed original
  const grants: ConsentGrant[] = [
    { id: "GR-3001", offerRecordId: "REC-1000", fields: ["ctc", "fixedPay", "role", "company"], recipient: "Lakeview Demo Bank — loan desk", purpose: "Home-loan income check", createdAt: iso(-1 * DAY), expiresAt: iso(6 * DAY), revokedAt: null },
    { id: "GR-3002", offerRecordId: "REC-1000", fields: ["ctc"], recipient: "Harbor Demo Rentals", purpose: "Rental application", createdAt: iso(-4 * DAY), expiresAt: iso(3 * DAY), revokedAt: iso(-2 * DAY) },
    { id: "GR-3003", offerRecordId: "REC-1000", fields: ["ctc", "variablePay"], recipient: "Summit Demo Recruiters", purpose: "Salary benchmarking", createdAt: iso(-8 * DAY), expiresAt: iso(-7 * DAY), revokedAt: null },
  ];
  for (const g of grants) {
    events.push({ at: g.createdAt, actor: "Candidate", action: "Consent granted", relatedRecord: g.id, description: `Shared ${g.fields.map((x) => FIELD_LABELS[x]).join(", ")} with ${g.recipient} for “${g.purpose}”.` });
    if (g.revokedAt) events.push({ at: g.revokedAt, actor: "Candidate", action: "Access revoked", relatedRecord: g.id, description: `Access for ${g.recipient} revoked.` });
  }

  // Fraud reports
  const mk = (id: string, at: string, d: Partial<FraudReport> & { description: string }) => {
    const r = buildReport(
      { offerId: "", linkedRecordId: "", domain: "", phone: "", paymentId: "", evidenceFiles: [], ...d },
      id,
      at,
      "Candidate",
      offers,
    );
    events.push({ at, actor: "Candidate", action: "Fraud report submitted", relatedRecord: id, description: `Report ${id} submitted; status Reported.` });
    return r;
  };
  const review = (r: FraudReport, at: string, action: string, note: string) => {
    r.history.push({ id: `${r.id}-H${r.history.length + 1}`, at, actor: "Reviewer", action, note });
    r.updatedAt = at;
    events.push({ at, actor: "Reviewer", action: "Reviewer action recorded", relatedRecord: r.id, description: `${action}${note ? ` — ${note}` : ""}` });
  };

  const r1 = mk("RPT-2001", iso(-14 * DAY), {
    offerId: "BP-DEMO-2207",
    domain: "bluepebble-careers.example",
    phone: "+91 90000 11122",
    paymentId: "bluepebble.hr@okdemo",
    description: "Offer from BluePebble Demo Labs asked for a ₹15,000 refundable security deposit via UPI before joining.",
    evidenceFiles: ["deposit_request_screenshot.png", "offer_letter_bp.pdf"],
  });
  const r2 = mk("RPT-2002", iso(-12 * DAY), {
    offerId: "bp demo 2207",
    phone: "090000-11122",
    paymentId: "BLUEPEBBLE.HR@OKDEMO",
    description: "Recruiter on a messaging app requested a joining deposit to the same UPI handle for a BluePebble offer.",
    evidenceFiles: ["chat_export.txt"],
  });
  review(r1, iso(-13 * DAY), "Moved Reported → Under review", "Started review.");
  review(r1, iso(-13 * DAY + HOUR), "Right of reply requested (simulated)", "Asked the named party to respond within 72 hours.");
  r1.rightOfReply = { status: "Requested", response: null, at: iso(-13 * DAY + HOUR) };
  review(r2, iso(-11 * DAY), "Moved Reported → Under review", "Linked to RPT-2001 by normalised UPI ID and phone.");
  review(r1, iso(-10 * DAY), "Moved Under review → Confirmed fraud (reviewer approved)", "Corroborated by RPT-2002; no reply received. Entities added to blacklist BL-0001.");
  r1.status = "Confirmed fraud";
  r1.reviewerApproval = true;
  r2.status = "Under review";
  events.push({ at: iso(-10 * DAY), actor: "Reviewer", action: "Blacklist entry added", relatedRecord: "BL-0001", description: "Reviewed entities from RPT-2001 added to the synthetic blacklist." });

  const r3 = mk("RPT-2003", iso(-2 * DAY), {
    offerId: "ns-demo-1042",
    linkedRecordId: "REC-1002",
    domain: "northstar.example",
    description: "Received a forwarded copy of NS-DEMO-1042 with a shortened candidate name and lower CTC from an unknown recruiter.",
    evidenceFiles: ["forwarded_copy.pdf"],
  });
  const r4 = mk("RPT-2004", iso(-7 * DAY), {
    offerId: "NS-DEMO-1042",
    domain: "northstar.example",
    description: "Suspected the Northstar offer was fake because the joining date was far away.",
    evidenceFiles: [],
  });
  review(r4, iso(-7 * DAY + 3 * HOUR), "Moved Reported → Under review", "");
  review(r4, iso(-7 * DAY + 4 * HOUR), "Right of reply requested (simulated)", "");
  r4.rightOfReply = { status: "Response recorded", response: "Northstar Demo Systems (simulated) states the offer was issued and the date is correct.", at: iso(-6 * DAY) };
  review(r4, iso(-6 * DAY), "Right-of-reply response recorded (simulated)", "Issuer response recorded.");
  review(r4, iso(-6 * DAY + HOUR), "Moved Under review → Dismissed", "Issuer-confirmed record REC-1000 matches; no corroborating evidence.");
  r4.status = "Dismissed";
  r4.appeals.push({ id: "RPT-2004-A1", at: iso(-5 * DAY), by: "Reporter (simulated)", kind: "Correction", text: "Reporter withdrew the concern after the issuer confirmation." });

  const sorted = [...events].sort((x, y) => x.at.localeCompare(y.at));
  return {
    version: STATE_VERSION,
    role: "Candidate",
    seq: SEQ_START,
    offers,
    grants,
    reports: [r1, r2, r3, r4],
    blacklist,
    audit: sorted.map((e, i) => ({ ...e, id: `EVT-${String(i + 1).padStart(4, "0")}` })),
    notificationsSeenAt: iso(-2 * DAY),
  };
}

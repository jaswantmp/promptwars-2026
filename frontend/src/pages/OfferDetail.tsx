import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Building2, Copy, FileText, Files, Flag, History, ListChecks, MessageSquare, Scale, Share2, ShieldCheck } from "lucide-react";
import { employerQuestions, FIELD_LABELS, fieldValue, MATCHING_NOTE, normaliseOfferId, reportsForOffer, VERIFIABLE_FIELDS } from "@/lib/analysis";
import { formatBytes, formatDateTime, formatINR } from "@/lib/format";
import { useDemo } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";
import { EmptyState, KeyValue, Notice, PageHeader, Panel, Section, Tip } from "@/components/og/Primitives";
import { CaseBadge, ComparisonBadge, IssuerBadge, Pill, RiskBadge } from "@/components/og/StatusBadge";
import { FindingCard } from "@/components/og/FindingCard";
import { ComparisonPanel } from "@/components/og/ComparisonPanel";
import { ActivityTimeline } from "@/components/og/ActivityTimeline";
import { ConfirmationDialog } from "@/components/og/ConfirmationDialog";

export default function OfferDetail() {
  const { offerId = "" } = useParams();
  const { state, actions } = useDemo();
  const navigate = useNavigate();
  const [confirmReq, setConfirmReq] = useState(false);

  const byRecord = state.offers.find((o) => o.id === offerId);
  const byOfferId = byRecord ? [] : state.offers.filter((o) => normaliseOfferId(o.fields.offerId) === normaliseOfferId(offerId));
  const o = byRecord ?? (byOfferId.length === 1 ? byOfferId[0] : undefined);

  if (!o) {
    return (
      <div>
        <PageHeader title="Offer Trust Record" />
        {byOfferId.length > 1 ? (
          <Panel title={`${byOfferId.length} records share offer ID ${offerId}`} description="A shared offer ID is not proof of fraud. Choose a record.">
            <ul className="space-y-2">
              {byOfferId.map((r) => (
                <li key={r.id}>
                  <Link to={`/offers/${r.id}`} data-testid={`offer-choice-${r.id}`} className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5 hover:bg-slate-50">
                    <span className="text-sm font-medium text-slate-900">{r.id} · {r.label} · {r.fields.candidate}</span>
                    <span className="flex gap-1.5"><RiskBadge level={r.aiRisk} /><IssuerBadge status={r.issuerStatus} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        ) : (
          <EmptyState testId="offer-not-found" icon={Files} title="Offer record not found" description={`No demo record matches “${offerId}”.`} action={<Button onClick={() => navigate("/offers")}>Back to Offer Records</Button>} />
        )}
      </div>
    );
  }

  const mismatch = o.comparisons.find((c) => c.kind === "Mismatch with issuer record");
  const reference = mismatch ? state.offers.find((x) => x.id === mismatch.relatedRecordId) : undefined;
  const reports = reportsForOffer(o, state.reports);
  const events = state.audit.filter((e) => e.relatedRecord === o.id).reverse();
  const questions = employerQuestions(o);
  const severityCounts = (["High", "Medium", "Low"] as const).map((s) => [s, o.findings.filter((f) => f.severity === s).length] as const);
  const lastVerification = [...o.verificationHistory].reverse()[0];

  const copyQuestions = async () => {
    try {
      await navigator.clipboard.writeText(questions.map((q, i) => `${i + 1}. ${q}`).join("\n"));
      toast.success("Questions copied to clipboard");
    } catch {
      toast.error("Clipboard unavailable — select and copy the questions manually.");
    }
  };

  return (
    <div>
      <button type="button" onClick={() => navigate("/offers")} data-testid="back-to-offers" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="size-4" /> Offer Records
      </button>
      <PageHeader
        eyebrow={`Offer Trust Record · ${o.id} · ${o.label}`}
        title={`${o.fields.offerId} — ${o.fields.company}`}
        description={`${o.fields.candidate} · ${o.fields.role} · ${o.fields.location}`}
        actions={
          <>
            {o.issuerStatus === "Unverified" && (
              <Button data-testid="request-verification-button" onClick={() => setConfirmReq(true)}>
                <Building2 className="size-4" /> Request issuer verification
              </Button>
            )}
            {o.issuerStatus === "Pending" && (
              <Button variant="outline" data-testid="open-verification-button" onClick={() => navigate(`/verification?record=${o.id}`)}>
                <Building2 className="size-4" /> Open in Company Verification
              </Button>
            )}
            {o.issuerStatus === "Confirmed" && (
              <Button variant="outline" data-testid="share-fields-button" onClick={() => navigate(`/sharing?record=${o.id}`)}>
                <Share2 className="size-4" /> Share confirmed fields
              </Button>
            )}
            <Button variant="outline" data-testid="report-offer-button" onClick={() => navigate(`/reports?record=${o.id}`)}>
              <Flag className="size-4" /> Report this offer
            </Button>
          </>
        }
      />
      {o.demoNote && <Notice tone="blue" className="mb-4" testId="record-demo-note">{o.demoNote}</Notice>}

      <div className="grid gap-4 md:grid-cols-2">
        <div data-testid="issuer-status-card" className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Signal 1 · Issuer status</p>
            <IssuerBadge status={o.issuerStatus} testId="detail-issuer-badge" />
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-slate-900">{o.issuerStatus}</p>
          <p className="mt-1 text-sm text-slate-600">
            {o.issuerStatus === "Disputed" && mismatch
              ? `Set by deterministic comparison with issuer-confirmed record ${mismatch.relatedRecordId}.`
              : lastVerification
                ? `${lastVerification.action} by ${lastVerification.actor} · ${formatDateTime(lastVerification.at)}`
                : "No issuer action yet. Changes only through an issuer action or deterministic comparison."}
          </p>
          {o.confirmation && (
            <div className="mt-3 rounded-md bg-green-50 px-3 py-2 text-xs text-green-900" data-testid="confirmation-summary">
              <p><span className="font-semibold">Issuer:</span> {o.confirmation.issuerName}</p>
              <p><span className="font-semibold">Confirmed:</span> {formatDateTime(o.confirmation.confirmedAt)} · {Object.keys(o.confirmation.confirmedFields).length} field(s)</p>
              <p className="break-all"><span className="font-semibold">demo hash:</span> <span className="font-mono" data-testid="confirmation-demo-hash">{o.confirmation.demoHash}</span></p>
              <p className="mt-1 italic">{MATCHING_NOTE}</p>
            </div>
          )}
        </div>
        <div data-testid="ai-risk-card" className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Signal 2 · AI risk (simulated)</p>
            <RiskBadge level={o.aiRisk} testId="detail-risk-badge" />
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-slate-900">{o.aiRisk}</p>
          <div className="mt-1 flex flex-wrap gap-3 text-sm text-slate-600">
            {severityCounts.map(([s, n]) => (
              <span key={s}>{n} {s.toLowerCase()}</span>
            ))}
            <span>· {o.findings.length} findings total</span>
          </div>
          <p className="mt-3 text-xs text-slate-500">Explains potential risks with evidence. It never declares an offer fraudulent and never changes issuer status.</p>
        </div>
      </div>

      <Panel className="mt-4" title="Offer details">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-4">
          <KeyValue label="Total CTC" value={formatINR(o.fields.ctc)} testId="detail-ctc" />
          <KeyValue label="Fixed pay" value={formatINR(o.fields.fixedPay)} testId="detail-fixed" />
          <KeyValue label="Variable pay" value={formatINR(o.fields.variablePay)} testId="detail-variable" />
          <KeyValue label="Joining date" value={o.fields.joiningDate} />
          <KeyValue label="Sender domain" value={o.fields.senderDomain} mono />
          <KeyValue label="Uploaded" value={formatDateTime(o.uploadedAt)} />
          <KeyValue label="File" value={`${o.fileName} · ${formatBytes(o.fileSize)}`} />
          <KeyValue label="Fingerprint" value={<Tip label="Sample document fingerprint used for exact-file matching."><span>{o.fingerprint}</span></Tip>} mono />
        </dl>
      </Panel>

      {mismatch && (
        <div className="mt-4">
          <ComparisonPanel record={o} comparison={mismatch} reference={reference} />
        </div>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <div className="space-y-3 xl:col-span-2">
          <Section testId="section-findings" title="Findings and evidence" count={o.findings.length} defaultOpen icon={ListChecks}>
            <div className="space-y-3">
              {o.findings.map((f) => (
                <FindingCard key={f.id} finding={f} />
              ))}
            </div>
          </Section>
          <Section testId="section-fields" title="Extracted fields" count={VERIFIABLE_FIELDS.length + 1} icon={FileText}>
            <table className="w-full text-sm">
              <tbody>
                {[...VERIFIABLE_FIELDS, "senderDomain" as const].map((k) => {
                  const d = o.fieldDecisions[k];
                  return (
                    <tr key={k} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pr-4 text-slate-500">{FIELD_LABELS[k]}</td>
                      <td className="py-2 pr-4 font-mono text-[13px] text-slate-900">{fieldValue(o.fields, k)}</td>
                      <td className="py-2 text-right">
                        {d ? <Pill tone={d.status === "Confirmed" ? "green" : "red"}>Issuer {d.status.toLowerCase()}</Pill> : <span className="text-xs text-slate-400">Not issuer-reviewed</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-blue-700">View synthetic document text</summary>
              <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-100">{o.documentText}</pre>
            </details>
          </Section>
          <Section testId="section-related" title="Related documents" count={o.comparisons.length} icon={Files}>
            {o.comparisons.length === 0 ? (
              <p className="text-sm text-slate-500">No related documents found by deterministic comparison.</p>
            ) : (
              <ul className="space-y-3">
                {o.comparisons.map((c) => (
                  <li key={c.relatedRecordId} className="rounded-md border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link to={`/offers/${c.relatedRecordId}`} className="font-mono text-sm font-semibold text-blue-700 hover:underline">{c.relatedRecordId}</Link>
                      <ComparisonBadge kind={c.kind} />
                    </div>
                    <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
                      {c.reasons.map((r) => <li key={r}>{r}</li>)}
                    </ul>
                    {c.diffs.length > 0 && (
                      <p className="mt-2 text-xs text-slate-700">
                        Differences: {c.diffs.map((d) => `${FIELD_LABELS[d.field]} (“${d.reference}” → “${d.uploaded}”)`).join("; ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-slate-500">A shared offer ID, matching template or common clause is not proof of fraud.</p>
          </Section>
          <Section testId="section-verification" title="Issuer verification history" count={o.verificationHistory.length} icon={ShieldCheck}>
            {o.verificationHistory.length === 0 ? (
              <p className="text-sm text-slate-500">No verification activity yet.</p>
            ) : (
              <ul className="space-y-2">
                {[...o.verificationHistory].reverse().map((v) => (
                  <li key={v.id} className="rounded-md border border-slate-200 px-3 py-2">
                    <p className="text-sm font-semibold text-slate-900">{v.action} <span className="font-normal text-slate-500">· {v.actor}</span></p>
                    <p className="text-xs text-slate-600">{v.detail}</p>
                    <p className="text-[11px] text-slate-400">{formatDateTime(v.at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section testId="section-reports" title="Related reports" count={reports.length} icon={Scale}>
            {reports.length === 0 ? (
              <p className="text-sm text-slate-500">No fraud reports reference this offer.</p>
            ) : (
              <ul className="space-y-2">
                {reports.map((r) => (
                  <li key={r.id}>
                    <Link to={`/reviewer?case=${r.id}`} className="flex items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2 hover:bg-slate-50">
                      <span className="min-w-0 truncate text-sm text-slate-800"><span className="font-mono font-semibold">{r.id}</span> · {r.description}</span>
                      <CaseBadge status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section testId="section-audit" title="Audit timeline" count={events.length} icon={History}>
            {events.length ? <ActivityTimeline events={events} testId="record-timeline" /> : <p className="text-sm text-slate-500">No events.</p>}
          </Section>
        </div>
        <div>
          <Panel
            testId="ask-employer-panel"
            title={<span className="flex items-center gap-2"><MessageSquare className="size-4 text-blue-700" /> Ask the Employer</span>}
            description="Questions generated from this record's findings"
            className="xl:sticky xl:top-28"
            actions={
              <Button size="sm" variant="outline" data-testid="copy-questions-button" onClick={copyQuestions}>
                <Copy className="size-3.5" /> Copy
              </Button>
            }
          >
            <ol className="space-y-2.5">
              {questions.map((q, i) => (
                <li key={q} data-testid={`employer-question-${i}`} className="flex gap-2.5 text-sm text-slate-700">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[11px] font-bold text-blue-700">{i + 1}</span>
                  {q}
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs text-slate-500">Contact the employer through details you find independently (e.g. the official website), not those in the offer.</p>
          </Panel>
        </div>
      </div>

      <ConfirmationDialog
        testId="request-verification-dialog"
        open={confirmReq}
        onOpenChange={setConfirmReq}
        title="Request issuer verification?"
        description={`A simulated request will be sent to ${o.fields.company}. Issuer status becomes Pending until the demo issuer reviews the fields in Company Verification.`}
        confirmLabel="Send request"
        onConfirm={() => {
          void actions
            .requestVerification(o.id)
            .then(() => {
              setConfirmReq(false);
              toast.success("Verification requested — status is now Pending");
            })
            .catch((err) => {
              toast.error(err instanceof Error ? err.message : "Failed to request verification.");
            });
        }}
      />
    </div>
  );
}

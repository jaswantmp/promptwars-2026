import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Scale, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { confirmationChecks, linkReports } from "@/lib/analysis";
import { formatDateTime } from "@/lib/format";
import { useDemo, type ReviewKind } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { EmptyState, PageHeader, Panel } from "@/components/og/Primitives";
import { RoleNotice } from "@/components/og/RoleNotice";
import { CaseBadge, Pill } from "@/components/og/StatusBadge";

export default function Reviewer() {
  const { state, actions } = useDemo();
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("case") ?? state.reports[0]?.id ?? "";
  const report = state.reports.find((r) => r.id === selectedId) ?? state.reports[0];

  const [note, setNote] = useState("");
  const [approved, setApproved] = useState(false);
  const [addToBlacklist, setAddToBlacklist] = useState(true);
  const [busy, setBusy] = useState(false);
  const isReviewer = state.role === "Reviewer";

  const links = report ? linkReports(report, state.reports) : [];
  const checks = report ? confirmationChecks(report, links) : null;

  const runDecision = async (kind: ReviewKind, clearNote = false) => {
    if (!report) return;
    setBusy(true);
    try {
      await actions.reviewerAction({
        reportId: report.id,
        kind,
        note,
        approved: kind === "confirm" ? approved : undefined,
        addToBlacklist: kind === "confirm" ? addToBlacklist : undefined,
      });
      if (clearNote) setNote("");
      toast.success(`Reviewer action '${kind}' recorded.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reviewer action failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Human Triage"
        title="Reviewer Console"
        description="Triage fraud reports with linked evidence, right-of-reply tracking and explicit reviewer approval before confirming fraud or adding entities to the simulated blacklist."
      />

      <RoleNotice required="Reviewer" action="triage cases and record reviewer decisions" />

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title={`Cases (${state.reports.length})`} description="Select a report to inspect" className="lg:col-span-1">
          {state.reports.length === 0 ? (
            <EmptyState icon={Scale} title="No cases" />
          ) : (
            <div className="space-y-2">
              {state.reports.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setParams({ case: r.id })}
                  className={`w-full rounded-md border p-3 text-left transition-colors ${
                    report?.id === r.id ? "border-blue-600 bg-blue-50/50" : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">{r.id}</span>
                    <CaseBadge status={r.status} />
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{r.description}</p>
                </button>
              ))}
            </div>
          )}
        </Panel>

        <Panel title={report ? `Case ${report.id}` : "Case detail"} className="lg:col-span-2">
          {!report ? (
            <EmptyState icon={Scale} title="Select a case" />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CaseBadge status={report.status} />
                <span className="text-xs text-slate-500">
                  Right of reply: <strong>{report.rightOfReply.status}</strong>
                </span>
              </div>

              <p className="text-sm text-slate-800">{report.description}</p>

              <div className="flex flex-wrap gap-1.5">
                {report.entities.map((e, i) => (
                  <Pill key={`${e.type}-${i}`} tone="slate">
                    {e.type}: {e.value}
                  </Pill>
                ))}
              </div>

              {checks && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <p className="font-semibold text-slate-900">Confirmation checklist</p>
                  <ul className="mt-1.5 space-y-1">
                    {checks.checks.map((item) => (
                      <li key={item.label} className="flex items-center gap-1.5">
                        <CheckCircle2 className={`size-3.5 ${item.met ? "text-green-700" : "text-slate-400"}`} />
                        <span>{item.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {isReviewer && (
                <div className="space-y-3 rounded-md border border-slate-200 p-3">
                  <Input
                    aria-label="Reviewer note or right-of-reply response"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Reviewer note or right-of-reply response..."
                  />
                  <div className="flex flex-wrap gap-2">
                    {report.status === "Reported" && (
                      <Button size="sm" disabled={busy} onClick={() => void runDecision("start-review")}>
                        Start review
                      </Button>
                    )}
                    {report.rightOfReply.status === "Not requested" && (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void runDecision("request-reply")}>
                        Request right of reply
                      </Button>
                    )}
                    {report.rightOfReply.status === "Requested" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy || !note.trim()}
                        onClick={() => void runDecision("record-reply", true)}
                      >
                        Record reply
                      </Button>
                    )}
                    {report.status === "Under review" && (
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void runDecision("dismiss")}>
                        Dismiss
                      </Button>
                    )}
                  </div>

                  {report.status === "Under review" && (
                    <div className="space-y-2 border-t border-slate-100 pt-3">
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <Checkbox checked={approved} onCheckedChange={(v) => setApproved(Boolean(v))} />
                        <span>Reviewer approval: I have reviewed linked evidence and right-of-reply status.</span>
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <Checkbox checked={addToBlacklist} onCheckedChange={(v) => setAddToBlacklist(Boolean(v))} />
                        <span>Add reviewed entities to simulated blacklist</span>
                      </label>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busy || !approved || !checks?.allMet}
                        onClick={() => void runDecision("confirm")}
                      >
                        <ShieldAlert className="size-3.5" /> Confirm fraud
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Case history</h3>
                <ul className="mt-2 space-y-2 text-xs text-slate-600">
                  {report.history.map((h) => (
                    <li key={h.id} className="rounded border border-slate-100 bg-slate-50 px-3 py-2">
                      <span className="font-semibold text-slate-900">{h.action}</span> · {h.actor} · {formatDateTime(h.at)}
                      {h.note && <p className="mt-0.5 text-slate-600">{h.note}</p>}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Panel>
      </div>

      <div id="blacklist">
        <Panel title={`Simulated Blacklist (${state.blacklist.length})`} description="Only reviewed and confirmed-fraud entities appear here">
          {state.blacklist.length === 0 ? (
            <EmptyState icon={ShieldAlert} title="No blacklist entries" />
          ) : (
            <div className="divide-y divide-slate-100">
              {state.blacklist.map((b) => (
                <div key={b.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">{b.id}</span>
                    <Pill tone="red">{b.status}</Pill>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{b.evidence}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {b.entities.map((e, i) => (
                      <Pill key={`${e.type}-${i}`} tone="slate">
                        {e.type}: {e.value}
                      </Pill>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Reviewed {formatDateTime(b.reviewedAt)} by {b.reviewer}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

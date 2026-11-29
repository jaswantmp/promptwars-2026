import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Building2, FileSearch, Files, Flag, ShieldCheck, TriangleAlert } from "lucide-react";
import { useDemo } from "@/state/DemoStore";
import { deriveMetrics } from "@/lib/analysis";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EmptyState, MetricCard, PageHeader, Panel } from "@/components/og/Primitives";
import { OfferTable } from "@/components/og/OfferTable";
import { ActivityTimeline } from "@/components/og/ActivityTimeline";
import { CaseBadge, IssuerBadge } from "@/components/og/StatusBadge";

export default function Dashboard() {
  const { state } = useDemo();
  const navigate = useNavigate();
  const m = deriveMetrics(state);
  const recent = [...state.offers].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
  const pending = state.offers.filter((o) => o.issuerStatus === "Pending");
  const reports = [...state.reports].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  const activity = [...state.audit].reverse().slice(0, 6);

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title="Recruitment Trust Overview"
        description="Inspect recruitment offers with two independent signals — issuer status and AI risk — then verify fields, share compensation with consent and report suspected fraud with evidence."
        actions={
          <>
            <Button data-testid="dashboard-analyse-button" onClick={() => navigate("/analysis")}>
              <FileSearch className="size-4" /> Analyse an Offer
            </Button>
            <Button variant="outline" data-testid="dashboard-view-records-button" onClick={() => navigate("/offers")}>
              <Files className="size-4" /> View Offer Records
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard testId="metric-offers-analysed" label="Offers Analysed" value={m.analysed} icon={FileSearch} hint="All offer records" onClick={() => navigate("/offers")} />
        <MetricCard testId="metric-issuer-confirmed" label="Issuer-confirmed Offers" value={m.confirmed} icon={ShieldCheck} tone="green" hint="Issuer status: Confirmed" onClick={() => navigate("/offers?issuer=Confirmed")} />
        <MetricCard testId="metric-requiring-review" label="Offers Requiring Review" value={m.review} icon={TriangleAlert} tone="amber" hint="Medium/High risk or Disputed" onClick={() => navigate("/offers?view=review")} />
        <MetricCard testId="metric-open-reports" label="Open Fraud Reports" value={m.openReports} icon={Flag} tone="red" hint="Reported or Under review" onClick={() => navigate("/reviewer")} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Recent offers"
          description="Click a row to open its Offer Trust Record"
          bodyClassName="p-0"
          actions={
            <Link to="/offers" className="text-xs font-semibold text-blue-700 hover:underline" data-testid="dashboard-all-offers-link">
              All records
            </Link>
          }
        >
          <OfferTable rows={recent} compact testId="dashboard-offer-table" />
        </Panel>
        <Panel title="Outstanding verification requests" description="Awaiting the simulated issuer" testId="dashboard-pending-panel">
          {pending.length === 0 ? (
            <EmptyState icon={Building2} title="No pending requests" description="Request issuer verification from an Offer Trust Record." />
          ) : (
            <ul className="space-y-2">
              {pending.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    data-testid={`dashboard-pending-${o.id}`}
                    onClick={() => navigate(`/verification?record=${o.id}`)}
                    className="flex w-full items-center justify-between gap-3 rounded-md border border-slate-200 px-3 py-2.5 text-left transition-colors hover:border-slate-300 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{o.fields.offerId} · {o.fields.candidate}</p>
                      <p className="truncate text-xs text-slate-500">{o.fields.company}</p>
                    </div>
                    <IssuerBadge status={o.issuerStatus} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          className="xl:col-span-2"
          title="Recent fraud reports"
          description="Synthetic reports in the reviewer workflow"
          actions={
            <Link to="/reports" className="text-xs font-semibold text-blue-700 hover:underline">
              Submit a report
            </Link>
          }
        >
          <ul className="divide-y divide-slate-100">
            {reports.map((r) => (
              <li key={r.id}>
                <button type="button" data-testid={`dashboard-report-${r.id}`} onClick={() => navigate(`/reviewer?case=${r.id}`)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50">
                  <span className="w-20 shrink-0 font-mono text-xs font-semibold text-slate-700">{r.id}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-700">{r.description}</span>
                  <span className="hidden text-xs text-slate-400 md:inline">{formatDateTime(r.updatedAt)}</span>
                  <CaseBadge status={r.status} />
                  <ArrowRight className="size-4 text-slate-400" />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel
          title="Recent activity"
          actions={
            <Link to="/activity" className="text-xs font-semibold text-blue-700 hover:underline" data-testid="dashboard-activity-link">
              Timeline
            </Link>
          }
        >
          <ActivityTimeline events={activity} compact testId="dashboard-activity" />
        </Panel>
      </div>

      <Panel
        className="mt-6"
        title="PromptWars 2026 Demo Walkthrough (Synthetic Data)"
        description="Step-by-step guided tour across verified, altered, fee-request, sharing, and reviewer workflows"
        testId="demo-walkthrough-panel"
      >
        <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[
            { step: "1", title: "Verified-style low-risk offer", desc: "Review Aarav Kumar's confirmed NovaTech offer (₹10.5L CTC).", to: "/offers/REC-1000" },
            { step: "2", title: "Altered offer mismatch", desc: "Compare Priya Sharma's ₹12L copy against confirmed ₹8L record.", to: "/offers/REC-1002" },
            { step: "3", title: "Recruitment deposit clause", desc: "Inspect Kavin Raj's ₹15,000 refundable deposit red flag.", to: "/offers/REC-1003" },
            { step: "4", title: "Consent-scoped recipient preview", desc: "Verify only authorized fields appear for grant GR-1001.", to: "/recipient-preview/GR-1001" },
            { step: "5", title: "Reviewer triage & decision", desc: "Switch to Reviewer view and inspect pending report RPT-2002.", to: "/reviewer?case=RPT-2002" },
            { step: "6", title: "Append-only audit timeline", desc: "Confirm every decision and sharing event is logged.", to: "/activity" },
          ].map((item) => (
            <li key={item.step}>
              <Link
                to={item.to}
                className="flex h-full flex-col justify-between rounded-md border border-slate-200 p-3.5 transition-colors hover:border-blue-300 hover:bg-blue-50/40"
              >
                <div>
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-blue-700">
                    Step {item.step}
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="mt-1 text-xs text-slate-600">{item.desc}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                  Open <ArrowRight className="size-3.5" />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

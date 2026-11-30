import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Files, Search, X } from "lucide-react";
import type { IssuerStatus, RiskLevel } from "@/lib/types";
import { useDemo } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Panel, selectClass } from "@/components/og/Primitives";
import { OfferTable } from "@/components/og/OfferTable";

const RISK_ORDER: Record<RiskLevel, number> = { High: 3, Medium: 2, Low: 1 };

export default function Offers() {
  const { state } = useDemo();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const risk = params.get("risk") ?? "all";
  const issuer = params.get("issuer") ?? "all";
  const sort = params.get("sort") ?? "updated-desc";
  const view = params.get("view") ?? "";

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (!value || value === "all") next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = state.offers.filter((o) => {
      if (term && ![o.id, o.fields.offerId, o.fields.company, o.fields.candidate, o.fields.role].some((v) => v.toLowerCase().includes(term))) return false;
      if (risk !== "all" && o.aiRisk !== risk) return false;
      if (issuer !== "all" && o.issuerStatus !== issuer) return false;
      if (view === "review" && !(o.aiRisk !== "Low" || o.issuerStatus === "Disputed")) return false;
      return true;
    });
    return list.sort((a, b) => {
      if (sort === "updated-asc") return a.updatedAt.localeCompare(b.updatedAt);
      if (sort === "risk") return RISK_ORDER[b.aiRisk] - RISK_ORDER[a.aiRisk] || b.updatedAt.localeCompare(a.updatedAt);
      if (sort === "offer") return a.fields.offerId.localeCompare(b.fields.offerId) || a.id.localeCompare(b.id);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [state.offers, q, risk, issuer, sort, view]);

  const filtered = q || risk !== "all" || issuer !== "all" || view;

  return (
    <div>
      <PageHeader eyebrow="Verify" title="Offer Records" description="Every analysed offer with its two independent signals. Click a row to open the Offer Trust Record." />
      <Panel bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <input
              data-testid="offers-search-input"
              aria-label="Search offer records"
              value={q}
              onChange={(e) => set("q", e.target.value)}
              placeholder="Search offer ID, record ID, company, candidate or role"
              className="h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <select data-testid="offers-risk-filter" aria-label="AI risk filter" value={risk} onChange={(e) => set("risk", e.target.value)} className={selectClass}>
              <option value="all">All AI risk</option>
              {(["High", "Medium", "Low"] as RiskLevel[]).map((r) => (
                <option key={r} value={r}>AI risk: {r}</option>
              ))}
            </select>
            <select data-testid="offers-issuer-filter" aria-label="Issuer status filter" value={issuer} onChange={(e) => set("issuer", e.target.value)} className={selectClass}>
              <option value="all">All issuer statuses</option>
              {(["Unverified", "Pending", "Confirmed", "Disputed"] as IssuerStatus[]).map((s) => (
                <option key={s} value={s}>Issuer: {s}</option>
              ))}
            </select>
            <select data-testid="offers-sort" aria-label="Sort" value={sort} onChange={(e) => set("sort", e.target.value)} className={selectClass}>
              <option value="updated-desc">Last updated (newest)</option>
              <option value="updated-asc">Last updated (oldest)</option>
              <option value="risk">AI risk (high first)</option>
              <option value="offer">Offer ID (A–Z)</option>
            </select>
            <Button variant="outline" data-testid="offers-clear-filters" disabled={!filtered} onClick={() => setParams(new URLSearchParams(), { replace: true })}>
              <X className="size-4" /> Clear filters
            </Button>
          </div>
        </div>
        {view === "review" && <p className="border-b border-slate-100 bg-amber-50 px-4 py-2 text-xs text-amber-900">Showing offers requiring review (Medium/High AI risk or Disputed issuer status).</p>}
        <p data-testid="offers-count" className="px-4 pt-3 text-xs text-slate-500">
          {rows.length} of {state.offers.length} records
        </p>
        {rows.length ? (
          <OfferTable rows={rows} />
        ) : (
          <div className="p-4">
            <EmptyState testId="offers-empty" icon={Files} title="No records match these filters" description="Adjust the search or clear filters." action={<Button variant="outline" onClick={() => setParams(new URLSearchParams())}>Clear filters</Button>} />
          </div>
        )}
      </Panel>
    </div>
  );
}

import { useNavigate } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import type { OfferRecord } from "@/lib/types";
import { comparisonIndicator } from "@/lib/analysis";
import { formatDateTime } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { IssuerBadge, Pill, RiskBadge } from "./StatusBadge";

export function OfferTable({ rows, compact, testId = "offer-table" }: { rows: OfferRecord[]; compact?: boolean; testId?: string }) {
  const navigate = useNavigate();
  return (
    <Table data-testid={testId}>
      <TableHeader>
        <TableRow className="bg-slate-50 hover:bg-slate-50">
          <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Offer ID</TableHead>
          <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Company</TableHead>
          <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Candidate</TableHead>
          {!compact && <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Role</TableHead>}
          <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">AI risk</TableHead>
          <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Issuer status</TableHead>
          {!compact && <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Duplicate / mismatch</TableHead>}
          <TableHead className="text-xs font-semibold uppercase tracking-wider text-slate-500">Last updated</TableHead>
          <TableHead className="sr-only">View</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((o) => {
          const ind = comparisonIndicator(o);
          return (
            <TableRow
              key={o.id}
              data-testid={`offer-row-${o.id}`}
              onClick={() => navigate(`/offers/${o.id}`)}
              className="cursor-pointer transition-colors duration-150 hover:bg-blue-50/40"
            >
              <TableCell>
                <div className="font-mono text-[13px] font-semibold text-slate-900">{o.fields.offerId}</div>
                <div className="font-mono text-[11px] text-slate-500">{o.id}</div>
              </TableCell>
              <TableCell className="text-slate-800">{o.fields.company}</TableCell>
              <TableCell className="text-slate-800">{o.fields.candidate}</TableCell>
              {!compact && <TableCell className="text-slate-600">{o.fields.role}</TableCell>}
              <TableCell>
                <RiskBadge level={o.aiRisk} />
              </TableCell>
              <TableCell>
                <IssuerBadge status={o.issuerStatus} />
              </TableCell>
              {!compact && <TableCell>{ind ? <Pill tone={ind.tone}>{ind.label}</Pill> : <span className="text-slate-400">—</span>}</TableCell>}
              <TableCell className="whitespace-nowrap text-xs text-slate-500">{formatDateTime(o.updatedAt)}</TableCell>
              <TableCell className="text-right">
                <button
                  type="button"
                  data-testid={`offer-view-${o.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/offers/${o.id}`);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50"
                >
                  View <ChevronRight className="size-3.5" />
                </button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

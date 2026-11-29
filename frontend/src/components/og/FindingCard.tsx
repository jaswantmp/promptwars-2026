import { ArrowRight, FileText } from "lucide-react";
import type { Finding } from "@/lib/types";
import { Pill, SeverityBadge } from "./StatusBadge";

export function FindingCard({ finding }: { finding: Finding }) {
  const border =
    finding.severity === "High" ? "border-l-red-500" : finding.severity === "Medium" ? "border-l-amber-500" : finding.severity === "Info" ? "border-l-blue-400" : "border-l-slate-300";
  return (
    <article data-testid={`finding-${finding.type}`} className={`rounded-md border border-l-4 border-slate-200 bg-white p-4 ${border}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-sm font-semibold text-slate-900">{finding.title}</h3>
        <div className="flex flex-wrap gap-1.5">
          <Pill tone="slate">{finding.source}</Pill>
          <SeverityBadge severity={finding.severity} />
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">{finding.explanation}</p>
      <div className="mt-3 rounded-md bg-slate-50 px-3 py-2">
        <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <FileText className="size-3" /> Supporting text · {finding.reference}
        </p>
        <p className="break-words font-mono text-[12.5px] leading-relaxed text-slate-800">{finding.evidence}</p>
      </div>
      <p className="mt-3 flex items-start gap-1.5 text-sm text-slate-800">
        <ArrowRight className="mt-0.5 size-4 shrink-0 text-blue-700" />
        <span>
          <span className="font-semibold">Recommended next action: </span>
          {finding.nextAction}
        </span>
      </p>
    </article>
  );
}

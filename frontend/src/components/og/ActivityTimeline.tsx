import { Link } from "react-router-dom";
import { Ban, Building2, CircleCheck, Eye, FileSearch, Flag, GitCompareArrows, RotateCcw, Scale, ShieldX, Upload, type LucideIcon } from "lucide-react";
import type { AuditAction, AuditEvent } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { Pill } from "./StatusBadge";

const ICONS: Record<AuditAction, LucideIcon> = {
  "Offer uploaded": Upload,
  "Analysis completed": FileSearch,
  "Duplicate/mismatch detected": GitCompareArrows,
  "Verification requested": Building2,
  "Issuer field confirmed": CircleCheck,
  "Issuer field disputed": ShieldX,
  "Issuer review finalised": Building2,
  "Consent granted": Eye,
  "Access revoked": Ban,
  "Fraud report submitted": Flag,
  "Reviewer action recorded": Scale,
  "Blacklist entry added": ShieldX,
  "Demo reset": RotateCcw,
};

export function recordLink(id: string): string | null {
  if (id.startsWith("REC-")) return `/offers/${id}`;
  if (id.startsWith("RPT-")) return `/reviewer?case=${id}`;
  if (id.startsWith("GR-")) return `/recipient-preview/${id}`;
  if (id.startsWith("BL-")) return "/reviewer#blacklist";
  return null;
}

/** Append-only audit timeline. Intentionally renders no edit or delete controls. */
export function ActivityTimeline({ events, compact, testId = "activity-timeline" }: { events: AuditEvent[]; compact?: boolean; testId?: string }) {
  return (
    <ol data-testid={testId} className="relative space-y-0">
      {events.map((e, i) => {
        const Icon = ICONS[e.action] ?? FileSearch;
        const link = recordLink(e.relatedRecord);
        return (
          <li key={e.id} data-testid={`audit-event-${e.id}`} className="relative flex gap-3 pb-4">
            {i < events.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-px bg-slate-200" aria-hidden />}
            <span className="z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600">
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-semibold text-slate-900">{e.action}</span>
                <Pill tone="slate">{e.actor}</Pill>
                {link ? (
                  <Link to={link} className="font-mono text-xs text-blue-700 hover:underline">
                    {e.relatedRecord}
                  </Link>
                ) : (
                  <span className="font-mono text-xs text-slate-500">{e.relatedRecord}</span>
                )}
              </div>
              <p className={`mt-0.5 text-sm text-slate-600 ${compact ? "line-clamp-1" : ""}`}>{e.description}</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {formatDateTime(e.at)} · <span className="font-mono">{e.id}</span>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

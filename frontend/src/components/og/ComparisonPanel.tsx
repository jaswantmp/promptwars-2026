import { Link } from "react-router-dom";
import { Check, GitCompareArrows, X } from "lucide-react";
import type { Comparison, OfferRecord } from "@/lib/types";
import { FIELD_LABELS, fieldValue, MATCHING_NOTE, NOT_PROOF_NOTE, VERIFIABLE_FIELDS } from "@/lib/analysis";
import { Notice } from "./Primitives";
import { ComparisonBadge } from "./StatusBadge";

/** Side-by-side diff of this document against the issuer-confirmed reference record. */
export function ComparisonPanel({ record, comparison, reference }: { record: OfferRecord; comparison: Comparison; reference: OfferRecord | undefined }) {
  const confirmed = reference?.confirmation?.confirmedFields ?? {};
  const changed = new Set(comparison.diffs.map((d) => d.field));
  return (
    <section data-testid="comparison-panel" className="rounded-lg border border-red-200 bg-white shadow-xs">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-red-100 bg-red-50/60 px-5 py-3.5">
        <div className="flex items-center gap-2">
          <GitCompareArrows className="size-4 text-red-700" />
          <h2 className="font-heading text-sm font-semibold text-slate-900">Comparison with issuer-confirmed record</h2>
        </div>
        <ComparisonBadge kind={comparison.kind} testId="comparison-kind-badge" />
      </header>
      <div className="space-y-4 p-5">
        <p className="text-sm text-slate-700">
          Matching offer ID <span className="font-mono font-semibold">{record.fields.offerId}</span> found in{" "}
          <Link to={`/offers/${comparison.relatedRecordId}`} className="font-semibold text-blue-700 hover:underline" data-testid="comparison-reference-link">
            {comparison.relatedRecordId}
          </Link>
          . Changed fields:{" "}
          <span data-testid="comparison-changed-fields" className="font-semibold text-red-800">
            {comparison.diffs.map((d) => FIELD_LABELS[d.field]).join(", ")}
          </span>
        </p>
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-2 font-semibold">Field</th>
                <th className="px-3 py-2 font-semibold">Issuer-confirmed ({comparison.relatedRecordId})</th>
                <th className="px-3 py-2 font-semibold">This document ({record.id})</th>
                <th className="px-3 py-2 font-semibold">Result</th>
              </tr>
            </thead>
            <tbody>
              {VERIFIABLE_FIELDS.filter((k) => confirmed[k] !== undefined).map((k) => {
                const diff = changed.has(k);
                return (
                  <tr key={k} data-testid={`diff-row-${k}`} className={diff ? "bg-red-50/70" : ""}>
                    <td className="border-t border-slate-100 px-3 py-2 font-medium text-slate-700">{FIELD_LABELS[k]}</td>
                    <td className="border-t border-slate-100 px-3 py-2 font-mono text-[13px] text-slate-900">{confirmed[k]}</td>
                    <td className={`border-t border-slate-100 px-3 py-2 font-mono text-[13px] ${diff ? "font-semibold text-red-800" : "text-slate-900"}`}>{fieldValue(record.fields, k)}</td>
                    <td className="border-t border-slate-100 px-3 py-2">
                      {diff ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                          <X className="size-3.5" /> Changed
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700">
                          <Check className="size-3.5" /> Match
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {reference?.confirmation && (
          <p className="text-xs text-slate-600">
            Reference confirmed by {reference.confirmation.issuerName} · demo hash{" "}
            <span className="font-mono text-slate-800">{reference.confirmation.demoHash}</span> — {MATCHING_NOTE}
          </p>
        )}
        <Notice tone="slate">
          Derived by deterministic field comparison against issuer-confirmed values — not by the AI risk result. {NOT_PROOF_NOTE}
        </Notice>
      </div>
    </section>
  );
}

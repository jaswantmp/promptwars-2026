import { useState } from "react";
import { Link } from "react-router-dom";
import { Building2, CheckCircle2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { FIELD_LABELS, fieldValue, VERIFIABLE_FIELDS } from "@/lib/analysis";
import { formatDateTime } from "@/lib/format";
import { useDemo } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, Notice, PageHeader, Panel } from "@/components/og/Primitives";
import { RoleNotice } from "@/components/og/RoleNotice";
import { IssuerBadge, RiskBadge } from "@/components/og/StatusBadge";

export default function Verification() {
  const { state, actions } = useDemo();
  const [disputeReason, setDisputeReason] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const isIssuer = state.role === "Company / HR";

  const pending = state.offers.filter((o) => o.issuerStatus === "Pending");
  const others = state.offers.filter((o) => o.issuerStatus !== "Pending");

  const runAction = async (id: string, fn: () => Promise<void>, successMsg?: string) => {
    setBusyId(id);
    try {
      await fn();
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verification action failed.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Simulated Issuer Desk"
        title="Company Verification"
        description="Confirm or dispute extracted offer fields as the simulated employer HR desk. AI risk never confirms an issuer — only explicit issuer decisions do."
      />

      <RoleNotice required="Company / HR" action="confirm or dispute fields as the simulated issuer" />

      <Notice tone="blue">
        Simulated workflow only. Confirming a field records a synthetic demo hash and does not verify a real-world employer.
      </Notice>

      <Panel
        title={`Pending verification requests (${pending.length})`}
        description="Offers awaiting field-by-field review by Company / HR"
        testId="verification-pending-panel"
      >
        {pending.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No pending verification requests"
            description="Request verification from any Unverified offer record to review it here."
            action={
              <Link to="/offers" className="text-sm font-semibold text-blue-700 hover:underline">
                Browse offer records
              </Link>
            }
          />
        ) : (
          <div className="space-y-5">
            {pending.map((o) => {
              const allDecided = VERIFIABLE_FIELDS.every((k) => Boolean(o.fieldDecisions[k]));
              const isBusy = busyId === o.id;
              return (
                <div key={o.id} className="rounded-lg border border-slate-200 p-4" data-testid={`verification-card-${o.id}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                    <div>
                      <Link to={`/offers/${o.id}`} className="font-heading text-base font-semibold text-slate-900 hover:text-blue-700 hover:underline">
                        {o.fields.offerId} · {o.fields.candidate}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {o.id} · {o.fields.company} · Updated {formatDateTime(o.updatedAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <IssuerBadge status={o.issuerStatus} />
                      <RiskBadge level={o.aiRisk} />
                    </div>
                  </div>

                  <div className="mt-3 divide-y divide-slate-100">
                    {VERIFIABLE_FIELDS.map((field) => {
                      const decision = o.fieldDecisions[field];
                      const key = `${o.id}:${field}`;
                      return (
                        <div key={field} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{FIELD_LABELS[field]}</p>
                            <p className="truncate text-sm font-medium text-slate-900">{fieldValue(o.fields, field)}</p>
                            {decision && (
                              <p className="text-xs text-slate-500">
                                {decision.status}
                                {decision.reason ? ` — ${decision.reason}` : ""}
                              </p>
                            )}
                          </div>
                          {isIssuer && (
                            <div className="flex flex-wrap items-center gap-2">
                              <Input
                                aria-label={`Dispute reason for ${FIELD_LABELS[field]}`}
                                value={disputeReason[key] ?? ""}
                                onChange={(e) => setDisputeReason((prev) => ({ ...prev, [key]: e.target.value }))}
                                placeholder="Dispute reason (optional)"
                                className="h-8 w-48 text-xs"
                              />
                              <Button
                                size="sm"
                                disabled={isBusy}
                                variant={decision?.status === "Confirmed" ? "default" : "outline"}
                                onClick={() => void runAction(o.id, () => actions.decideField(o.id, field, "Confirmed", null))}
                              >
                                <CheckCircle2 className="size-3.5" /> Confirm
                              </Button>
                              <Button
                                size="sm"
                                disabled={isBusy}
                                variant={decision?.status === "Disputed" ? "destructive" : "outline"}
                                onClick={() =>
                                  void runAction(o.id, () =>
                                    actions.decideField(
                                      o.id,
                                      field,
                                      "Disputed",
                                      (disputeReason[key] ?? "").trim() || "Field does not match issuer records",
                                    ),
                                  )
                                }
                              >
                                <ShieldAlert className="size-3.5" /> Dispute
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {isIssuer && (
                    <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                      <Button
                        size="sm"
                        disabled={isBusy}
                        onClick={() =>
                          void runAction(
                            o.id,
                            () => actions.confirmRemainingAndFinalise(o.id),
                            allDecided ? "Issuer review finalised." : "Remaining fields confirmed and review finalised.",
                          )
                        }
                      >
                        {allDecided ? "Finalise issuer review" : "Confirm remaining & finalise"}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Panel>

      <Panel title={`Other offer records (${others.length})`} description="Unverified, Confirmed or Disputed offers">
        <div className="divide-y divide-slate-100">
          {others.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <Link to={`/offers/${o.id}`} className="text-sm font-semibold text-slate-900 hover:text-blue-700 hover:underline">
                  {o.fields.offerId} · {o.fields.candidate}
                </Link>
                <p className="text-xs text-slate-500">
                  {o.id} · {o.fields.company}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <IssuerBadge status={o.issuerStatus} />
                <RiskBadge level={o.aiRisk} />
                {o.issuerStatus === "Unverified" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === o.id}
                    onClick={() =>
                      void runAction(o.id, () => actions.requestVerification(o.id), "Verification requested.")
                    }
                  >
                    Request verification
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

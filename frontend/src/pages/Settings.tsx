import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import type { DemoRole } from "@/lib/types";
import { DEMO_ROLES } from "@/lib/types";
import { nowIso, useDemo } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/og/ConfirmationDialog";
import { KeyValue, Notice, PageHeader, Panel, selectClass } from "@/components/og/Primitives";

export default function Settings() {
  const { state, dispatch, storageMode } = useDemo();
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Prototype Configuration"
        title="Settings and Demo Data"
        description="Inspect synthetic demo state, switch demo views or restore the seeded OfferGuard AI dataset."
      />

      <Notice tone="amber">
        This is a frontend-only prototype using synthetic data. No real employer verification, authentication or external API calls occur.
      </Notice>

      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Demo state summary">
          <dl className="grid grid-cols-2 gap-4">
            <KeyValue label="Storage mode" value={storageMode} mono />
            <KeyValue label="Active demo view" value={state.role} />
            <KeyValue label="Offer records" value={state.offers.length} />
            <KeyValue label="Consent grants" value={state.grants.length} />
            <KeyValue label="Fraud reports" value={state.reports.length} />
            <KeyValue label="Audit events" value={state.audit.length} />
          </dl>
        </Panel>

        <Panel title="Demo view & reset">
          <div className="space-y-4">
            <div>
              <label htmlFor="settings-role" className="block text-sm font-medium text-slate-900">
                Active demo view
              </label>
              <select
                id="settings-role"
                value={state.role}
                onChange={(e) => dispatch({ type: "SET_ROLE", role: e.target.value as DemoRole })}
                className={`${selectClass} mt-1 w-full`}
              >
                {DEMO_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <Button variant="outline" onClick={() => setConfirmReset(true)} data-testid="reset-demo-button">
                <RotateCcw className="size-4" /> Restore seeded demo data
              </Button>
              <p className="mt-2 text-xs text-slate-500">
                Restores seeded offers, grants, reports and blacklist entries. Earlier audit events remain in the append-only timeline.
              </p>
            </div>
          </div>
        </Panel>
      </div>

      <ConfirmationDialog
        testId="reset-demo-dialog"
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Restore seeded demo data?"
        description="Current offers, grants and reports will be reset to the initial synthetic dataset. Existing audit events are retained."
        confirmLabel="Restore demo data"
        onConfirm={() => {
          dispatch({ type: "RESET", at: nowIso() });
          setConfirmReset(false);
          toast.success("Seeded demo data restored.");
        }}
      />
    </div>
  );
}

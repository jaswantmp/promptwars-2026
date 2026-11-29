import { useState } from "react";
import { Link } from "react-router-dom";
import { Eye, Share2 } from "lucide-react";
import { toast } from "sonner";
import { FIELD_LABELS, grantStatus, SHARE_FIELDS } from "@/lib/analysis";
import { formatDateTime } from "@/lib/format";
import type { ShareField } from "@/lib/types";
import { useDemo, useNow } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState, PageHeader, Panel, selectClass } from "@/components/og/Primitives";
import { GrantBadge } from "@/components/og/StatusBadge";

export default function Sharing() {
  const { state, actions } = useDemo();
  const now = useNow();

  const [offerRecordId, setOfferRecordId] = useState(state.offers[0]?.id ?? "");
  const [recipient, setRecipient] = useState("");
  const [purpose, setPurpose] = useState("");
  const [days, setDays] = useState("7");
  const [fields, setFields] = useState<ShareField[]>(["company", "role", "ctc"]);
  const [submitting, setSubmitting] = useState(false);

  const selectedOfferId = state.offers.some((o) => o.id === offerRecordId)
    ? offerRecordId
    : (state.offers[0]?.id ?? "");

  const toggleField = (f: ShareField) => {
    setFields((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOfferId || !recipient.trim() || !purpose.trim() || fields.length === 0) {
      toast.error("Select an offer, at least one field, recipient and purpose.");
      return;
    }
    setSubmitting(true);
    try {
      const grant = await actions.createGrant({
        offerRecordId: selectedOfferId,
        fields,
        recipient: recipient.trim(),
        purpose: purpose.trim(),
        expiresInDays: Math.max(1, Number(days) || 7),
      });
      toast.success(`Consent grant ${grant.id} created.`);
      setRecipient("");
      setPurpose("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create consent grant.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevoke = async (grantId: string) => {
    try {
      await actions.revokeGrant(grantId);
      toast.success(`Consent grant ${grantId} revoked.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke consent grant.");
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Consent-Gated Sharing"
        title="Compensation Sharing"
        description="Share selected offer fields with a named recipient for a stated purpose and expiry window. Recipients see only the fields you explicitly include."
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Create consent grant" description="Select an offer and fields to share" className="lg:col-span-2">
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <div>
              <Label htmlFor="share-offer">Offer record</Label>
              <select
                id="share-offer"
                value={selectedOfferId}
                onChange={(e) => setOfferRecordId(e.target.value)}
                className={`${selectClass} mt-1 w-full`}
              >
                {state.offers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {o.fields.offerId} ({o.fields.company})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="share-recipient">Recipient</Label>
              <Input
                id="share-recipient"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="e.g. FinTrust Bank Loan Desk"
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="share-purpose">Purpose</Label>
              <Input
                id="share-purpose"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g. Employment and compensation check"
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="share-days">Expires in (days)</Label>
              <Input
                id="share-days"
                type="number"
                min={1}
                max={90}
                value={days}
                onChange={(e) => setDays(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <p className="text-sm font-medium text-slate-900">Fields to share</p>
              <div className="mt-2 space-y-2">
                {SHARE_FIELDS.map((f) => (
                  <label key={f} className="flex items-center gap-2 text-sm text-slate-700">
                    <Checkbox checked={fields.includes(f)} onCheckedChange={() => toggleField(f)} />
                    <span>{FIELD_LABELS[f]}</span>
                  </label>
                ))}
              </div>
            </div>

            <Button type="submit" disabled={submitting} className="w-full" data-testid="create-grant-button">
              <Share2 className="size-4" /> {submitting ? "Creating..." : "Create consent grant"}
            </Button>
          </form>
        </Panel>

        <Panel
          title={`Consent grants (${state.grants.length})`}
          description="Active, revoked and expired sharing grants"
          className="lg:col-span-3"
        >
          {state.grants.length === 0 ? (
            <EmptyState icon={Share2} title="No consent grants yet" description="Create a grant on the left to preview recipient-scoped sharing." />
          ) : (
            <div className="divide-y divide-slate-100">
              {[...state.grants].reverse().map((g) => {
                const status = grantStatus(g, now);
                return (
                  <div key={g.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-700">{g.id}</span>
                        <GrantBadge status={status} />
                        <Link to={`/offers/${g.offerRecordId}`} className="font-mono text-xs text-blue-700 hover:underline">
                          {g.offerRecordId}
                        </Link>
                      </div>
                      <p className="mt-1 text-sm font-semibold text-slate-900">{g.recipient}</p>
                      <p className="text-xs text-slate-600">{g.purpose}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Fields: {g.fields.map((f) => FIELD_LABELS[f]).join(", ")} · Expires {formatDateTime(g.expiresAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Link
                        to={`/recipient-preview/${g.id}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="size-3.5" /> Preview
                      </Link>
                      {status === "Active" && (
                        <Button size="sm" variant="outline" onClick={() => void handleRevoke(g.id)}>
                          Revoke
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

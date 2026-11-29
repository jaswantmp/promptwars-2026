import { useState } from "react";
import { Link } from "react-router-dom";
import { Flag } from "lucide-react";
import { toast } from "sonner";
import { formatDateTime } from "@/lib/format";
import { useDemo } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, PageHeader, Panel, selectClass } from "@/components/og/Primitives";
import { CaseBadge, Pill } from "@/components/og/StatusBadge";

export default function Reports() {
  const { state, actions } = useDemo();
  const [linkedRecordId, setLinkedRecordId] = useState(state.offers[0]?.id ?? "");
  const [offerId, setOfferId] = useState(state.offers[0]?.fields.offerId ?? "");
  const [domain, setDomain] = useState("");
  const [phone, setPhone] = useState("");
  const [paymentId, setPaymentId] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 5) {
      toast.error("Provide a description of at least 5 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const report = await actions.submitReport({
        offerId: offerId.trim(),
        linkedRecordId,
        domain: domain.trim(),
        phone: phone.trim(),
        paymentId: paymentId.trim(),
        description: description.trim(),
        evidenceFiles: [],
      });
      toast.success(`Fraud report ${report.id} submitted.`);
      setDomain("");
      setPhone("");
      setPaymentId("");
      setDescription("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit fraud report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Evidence Submission"
        title="Fraud Reports"
        description="Submit suspected recruitment fraud with observable entities (domain, phone, payment ID, offer ID). Reports enter Reported status for human reviewer triage."
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Panel title="Submit fraud report" description="Simulated case intake" className="lg:col-span-2">
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            <div>
              <Label htmlFor="report-record">Linked offer record</Label>
              <select
                id="report-record"
                value={linkedRecordId}
                onChange={(e) => {
                  const nextRec = e.target.value;
                  setLinkedRecordId(nextRec);
                  const found = state.offers.find((o) => o.id === nextRec);
                  if (found) setOfferId(found.fields.offerId);
                }}
                className={`${selectClass} mt-1 w-full`}
              >
                <option value="">None / external offer</option>
                {state.offers.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {o.fields.offerId} ({o.fields.company})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="report-offer-id">Offer ID</Label>
              <Input id="report-offer-id" value={offerId} onChange={(e) => setOfferId(e.target.value)} placeholder="e.g. NV-2026-4412" className="mt-1" />
            </div>
            <div>
              <Label htmlFor="report-domain">Sender domain</Label>
              <Input id="report-domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="e.g. hr-careers-verify.example" className="mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="report-phone">Phone</Label>
                <Input id="report-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98..." className="mt-1" />
              </div>
              <div>
                <Label htmlFor="report-payment">UPI / payment ID</Label>
                <Input id="report-payment" value={paymentId} onChange={(e) => setPaymentId(e.target.value)} placeholder="desk@upi" className="mt-1" />
              </div>
            </div>
            <div>
              <Label htmlFor="report-desc">Evidence summary</Label>
              <Textarea
                id="report-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the fee demand, domain mismatch or suspicious clause..."
                className="mt-1"
              />
            </div>
            <Button type="submit" disabled={submitting} className="w-full" data-testid="submit-report-button">
              <Flag className="size-4" /> {submitting ? "Submitting..." : "Submit fraud report"}
            </Button>
          </form>
        </Panel>

        <Panel title={`Submitted reports (${state.reports.length})`} description="Click a case to inspect in Reviewer Console" className="lg:col-span-3">
          {state.reports.length === 0 ? (
            <EmptyState icon={Flag} title="No fraud reports" description="Submitted reports will appear here." />
          ) : (
            <div className="divide-y divide-slate-100">
              {[...state.reports].reverse().map((r) => (
                <div key={r.id} className="py-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link to={`/reviewer?case=${r.id}`} className="font-mono text-sm font-semibold text-blue-700 hover:underline">
                      {r.id}
                    </Link>
                    <CaseBadge status={r.status} />
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{r.description}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {r.entities.map((ent, idx) => (
                      <Pill key={`${ent.type}-${idx}`} tone="slate">
                        {ent.type}: {ent.value}
                      </Pill>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">
                    Updated {formatDateTime(r.updatedAt)} · Reported by {r.reporterRole}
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

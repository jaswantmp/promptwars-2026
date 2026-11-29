import { Link, useNavigate, useParams } from "react-router-dom";
import { Eye } from "lucide-react";
import { FIELD_LABELS, fieldValue, grantStatus } from "@/lib/analysis";
import { formatDateTime } from "@/lib/format";
import { useDemo, useNow } from "@/state/DemoStore";
import { EmptyState, KeyValue, Notice, PageHeader, Panel, selectClass } from "@/components/og/Primitives";
import { GrantBadge, IssuerBadge } from "@/components/og/StatusBadge";

export default function RecipientPreview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state } = useDemo();
  const now = useNow();

  const grant = (id ? state.grants.find((g) => g.id === id) : undefined) ?? state.grants[0];
  const offer = grant ? state.offers.find((o) => o.id === grant.offerRecordId) : undefined;
  const status = grant ? grantStatus(grant, now) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Consent-Scoped View"
        title="Recipient Preview"
        description="Shows exactly what an external recipient can see for a consent grant — never unshared fields, raw documents or internal findings."
        actions={
          state.grants.length > 0 && (
            <select
              aria-label="Select consent grant"
              value={grant?.id ?? ""}
              onChange={(e) => navigate(`/recipient-preview/${e.target.value}`)}
              className={selectClass}
            >
              {state.grants.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.id} · {g.recipient}
                </option>
              ))}
            </select>
          )
        }
      />

      {!grant || !offer || !status ? (
        <EmptyState
          icon={Eye}
          title="No consent grant selected"
          description="Create a consent grant in Compensation Sharing to preview recipient-scoped access."
          action={
            <Link to="/sharing" className="text-sm font-semibold text-blue-700 hover:underline">
              Go to Compensation Sharing
            </Link>
          }
        />
      ) : (
        <Panel
          title={`${grant.id} · ${grant.recipient}`}
          description={`Purpose: ${grant.purpose} · Expires ${formatDateTime(grant.expiresAt)}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <GrantBadge status={status} />
              <IssuerBadge status={offer.issuerStatus} />
            </div>
          }
        >
          {status !== "Active" ? (
            <Notice tone="amber">
              This consent grant is <strong>{status}</strong>. Shared fields are no longer accessible to the recipient.
            </Notice>
          ) : (
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {grant.fields.map((f) => (
                <KeyValue key={f} label={FIELD_LABELS[f]} value={fieldValue(offer.fields, f)} />
              ))}
            </dl>
          )}
        </Panel>
      )}
    </div>
  );
}

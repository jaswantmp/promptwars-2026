import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Eye } from "lucide-react";
import { FIELD_LABELS, fieldValue, grantStatus } from "@/lib/analysis";
import { offerGuardApi, type ApiShareGrantPreviewResponse } from "@/lib/api";
import { formatDateTime, formatINR } from "@/lib/format";
import { useDemo, useNow } from "@/state/DemoStore";
import { EmptyState, KeyValue, Notice, PageHeader, Panel, selectClass } from "@/components/og/Primitives";
import { GrantBadge, IssuerBadge } from "@/components/og/StatusBadge";

export default function RecipientPreview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { state, dataMode } = useDemo();
  const now = useNow();

  const grant = (id ? state.grants.find((g) => g.id === id) : undefined) ?? state.grants[0];
  const offer = grant ? state.offers.find((o) => o.id === grant.offerRecordId) : undefined;
  const localStatus = grant ? grantStatus(grant, now) : null;

  const [apiPreview, setApiPreview] = useState<ApiShareGrantPreviewResponse | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (dataMode !== "backend" || !grant?.id) {
      setApiPreview(null);
      setApiError(null);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setApiError(null);
    void offerGuardApi
      .previewGrant(grant.id, ctrl.signal)
      .then((res) => setApiPreview(res))
      .catch((err) => {
        if (!ctrl.signal.aborted) {
          setApiPreview(null);
          setApiError(err instanceof Error ? err.message : "Access denied.");
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [dataMode, grant?.id, grant?.revokedAt]);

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

      {!grant || !localStatus ? (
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
              <GrantBadge status={apiPreview?.status ?? localStatus} />
              {(apiPreview?.issuerStatus ?? offer?.issuerStatus) && (
                <IssuerBadge status={(apiPreview?.issuerStatus ?? offer?.issuerStatus)!} />
              )}
            </div>
          }
        >
          {dataMode === "backend" ? (
            loading ? (
              <p className="text-sm text-slate-500">Verifying consent grant with backend...</p>
            ) : apiError ? (
              <Notice tone="amber" testId="recipient-preview-denied">
                {apiError}
              </Notice>
            ) : apiPreview ? (
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Object.entries(apiPreview.sharedFields).map(([k, v]) => (
                  <KeyValue
                    key={k}
                    label={FIELD_LABELS[k as keyof typeof FIELD_LABELS] ?? k}
                    value={typeof v === "number" ? formatINR(v) : String(v)}
                  />
                ))}
              </dl>
            ) : null
          ) : localStatus !== "Active" || !offer ? (
            <Notice tone="amber">
              This consent grant is <strong>{localStatus}</strong>. Shared fields are no longer accessible to the recipient.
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

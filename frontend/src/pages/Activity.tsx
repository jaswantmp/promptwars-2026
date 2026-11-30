import { useMemo, useState } from "react";
import { History } from "lucide-react";
import { useDemo } from "@/state/DemoStore";
import { Input } from "@/components/ui/input";
import { ActivityTimeline } from "@/components/og/ActivityTimeline";
import { EmptyState, PageHeader, Panel } from "@/components/og/Primitives";

export default function Activity() {
  const { state } = useDemo();
  const [q, setQ] = useState("");

  const events = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = [...state.audit].reverse();
    if (!term) return list;
    return list.filter((e) =>
      [e.id, e.action, e.actor, e.relatedRecord, e.description].some((v) => v.toLowerCase().includes(term)),
    );
  }, [state.audit, q]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Append-Only Log"
        title="Activity / Audit Timeline"
        description="Chronological record of uploads, analyses, issuer verification decisions, consent grants, fraud reports and demo resets."
      />

      <Panel
        title={`Audit events (${events.length})`}
        actions={
          <Input
            aria-label="Filter audit events"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by action, record ID or actor"
            className="h-8 w-64 text-xs"
          />
        }
      >
        {events.length === 0 ? (
          <EmptyState icon={History} title="No matching audit events" />
        ) : (
          <ActivityTimeline events={events} testId="full-activity-timeline" />
        )}
      </Panel>
    </div>
  );
}

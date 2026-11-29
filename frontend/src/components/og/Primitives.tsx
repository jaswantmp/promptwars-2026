import { useState, type ReactNode } from "react";
import { ChevronDown, Info, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{eyebrow}</p>}
        <h1 data-testid="page-title" className="font-heading text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
          {title}
        </h1>
        {description && <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, description, actions, children, className, testId, bodyClassName }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; testId?: string; bodyClassName?: string }) {
  return (
    <section data-testid={testId} className={cn("rounded-lg border border-slate-200 bg-white shadow-xs", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="font-heading text-base font-semibold text-slate-900">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function MetricCard({ label, value, icon: Icon, hint, onClick, tone = "blue", testId }: { label: string; value: number | string; icon: LucideIcon; hint?: string; onClick?: () => void; tone?: "blue" | "green" | "amber" | "red"; testId?: string }) {
  const tones = { blue: "text-blue-700 bg-blue-50", green: "text-green-700 bg-green-50", amber: "text-amber-700 bg-amber-50", red: "text-red-700 bg-red-50" };
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="group rounded-lg border border-slate-200 bg-white p-5 text-left shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-slate-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
    >
      <div className="flex items-start justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
        <span className={cn("rounded-md p-1.5", tones[tone])}>
          <Icon className="size-4" />
        </span>
      </div>
      <p data-testid={testId ? `${testId}-value` : undefined} className="mt-3 font-heading text-3xl font-bold tabular-nums text-slate-900">
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-slate-500 group-hover:text-slate-700">{hint}</p>}
    </button>
  );
}

export function EmptyState({ icon: Icon, title, description, action, testId }: { icon: LucideIcon; title: string; description?: string; action?: ReactNode; testId?: string }) {
  return (
    <div data-testid={testId} className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center">
      <span className="mb-3 rounded-full bg-white p-3 text-slate-500 shadow-xs">
        <Icon className="size-5" />
      </span>
      <p className="font-heading text-sm font-semibold text-slate-900">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

const NOTICE = {
  blue: "border-blue-200 bg-blue-50 text-blue-900",
  amber: "border-amber-200 bg-amber-50 text-amber-900",
  red: "border-red-200 bg-red-50 text-red-900",
  green: "border-green-200 bg-green-50 text-green-900",
  slate: "border-slate-200 bg-slate-50 text-slate-700",
};
export function Notice({ tone = "blue", icon: Icon = Info, children, testId, className }: { tone?: keyof typeof NOTICE; icon?: LucideIcon; children: ReactNode; testId?: string; className?: string }) {
  return (
    <div data-testid={testId} className={cn("flex gap-2.5 rounded-md border px-3.5 py-2.5 text-sm leading-relaxed", NOTICE[tone], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Tip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[260px] -translate-x-1/2 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-normal leading-snug text-white opacity-0 shadow-md transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

export function Section({ title, count, defaultOpen = false, children, testId, icon: Icon }: { title: string; count?: number; defaultOpen?: boolean; children: ReactNode; testId: string; icon?: LucideIcon }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-lg border border-slate-200 bg-white shadow-xs">
      <button
        type="button"
        data-testid={`${testId}-toggle`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-slate-50"
      >
        <span className="flex items-center gap-2 font-heading text-sm font-semibold text-slate-900">
          {Icon && <Icon className="size-4 text-slate-500" />}
          {title}
          {count !== undefined && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{count}</span>}
        </span>
        <ChevronDown className={cn("size-4 text-slate-500 transition-transform duration-200", open && "rotate-180")} />
      </button>
      {open && (
        <div data-testid={`${testId}-content`} className="border-t border-slate-100 px-5 py-4">
          {children}
        </div>
      )}
    </section>
  );
}

export function KeyValue({ label, value, mono, testId }: { label: string; value: ReactNode; mono?: boolean; testId?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wider text-slate-500">{label}</dt>
      <dd data-testid={testId} className={cn("mt-1 truncate text-sm font-medium text-slate-900", mono && "font-mono text-[13px]")}>
        {value}
      </dd>
    </div>
  );
}

export const selectClass =
  "h-9 rounded-md border border-slate-200 bg-white px-2.5 text-sm text-slate-800 shadow-xs transition-[border-color,box-shadow] focus-visible:border-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/30";

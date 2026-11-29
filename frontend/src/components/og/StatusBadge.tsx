import type { ReactNode } from "react";
import { Ban, CircleCheck, CircleX, Clock, Copy, Eye, Gauge, Info, Shield, ShieldAlert, ShieldCheck, TriangleAlert } from "lucide-react";
import type { CaseStatus, ComparisonKind, GrantStatus, IssuerStatus, RiskLevel, Severity } from "@/lib/types";
import { cn } from "@/lib/utils";

export type Tone = "green" | "amber" | "red" | "slate" | "blue";

const TONES: Record<Tone, string> = {
  green: "bg-[#DCFCE7] text-[#14532D] border-[#BBF7D0]",
  amber: "bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]",
  red: "bg-[#FEE2E2] text-[#7F1D1D] border-[#FECACA]",
  slate: "bg-[#F1F5F9] text-[#334155] border-[#E2E8F0]",
  blue: "bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]",
};

export function Pill({ tone, icon, children, className, testId, title }: { tone: Tone; icon?: ReactNode; children: ReactNode; className?: string; testId?: string; title?: string }) {
  return (
    <span
      data-testid={testId}
      title={title}
      className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold [&_svg]:size-3.5", TONES[tone], className)}
    >
      {icon}
      {children}
    </span>
  );
}

const ISSUER: Record<IssuerStatus, { tone: Tone; icon: ReactNode; tip: string }> = {
  Confirmed: { tone: "green", icon: <ShieldCheck />, tip: "Fields confirmed by the simulated issuer. Matching reference, not proof of authenticity." },
  Pending: { tone: "amber", icon: <Clock />, tip: "Verification requested; awaiting the simulated issuer." },
  Unverified: { tone: "slate", icon: <Shield />, tip: "No issuer action yet. AI analysis never confirms an issuer." },
  Disputed: { tone: "red", icon: <ShieldAlert />, tip: "Disputed by the issuer or by deterministic comparison with issuer-confirmed fields." },
};

export function IssuerBadge({ status, testId }: { status: IssuerStatus; testId?: string }) {
  const c = ISSUER[status];
  return (
    <Pill tone={c.tone} icon={c.icon} testId={testId} title={c.tip}>
      Issuer: {status}
    </Pill>
  );
}

const RISK: Record<RiskLevel, Tone> = { Low: "green", Medium: "amber", High: "red" };
export function RiskBadge({ level, testId }: { level: RiskLevel; testId?: string }) {
  return (
    <Pill tone={RISK[level]} icon={<Gauge />} testId={testId} title="Simulated AI risk — explains potential risk, never a fraud verdict.">
      AI risk: {level}
    </Pill>
  );
}

const SEV: Record<Severity, { tone: Tone; icon: ReactNode }> = {
  High: { tone: "red", icon: <TriangleAlert /> },
  Medium: { tone: "amber", icon: <TriangleAlert /> },
  Low: { tone: "slate", icon: <Info /> },
  Info: { tone: "blue", icon: <Info /> },
};
export function SeverityBadge({ severity, testId }: { severity: Severity; testId?: string }) {
  return (
    <Pill tone={SEV[severity].tone} icon={SEV[severity].icon} testId={testId}>
      {severity === "Info" ? "Info" : `${severity} severity`}
    </Pill>
  );
}

const CASE: Record<CaseStatus, { tone: Tone; icon: ReactNode }> = {
  Reported: { tone: "blue", icon: <Info /> },
  "Under review": { tone: "amber", icon: <Clock /> },
  "Confirmed fraud": { tone: "red", icon: <CircleX /> },
  Dismissed: { tone: "slate", icon: <CircleCheck /> },
};
export function CaseBadge({ status, testId }: { status: CaseStatus; testId?: string }) {
  return (
    <Pill tone={CASE[status].tone} icon={CASE[status].icon} testId={testId}>
      {status}
    </Pill>
  );
}

const GRANT: Record<GrantStatus, { tone: Tone; icon: ReactNode }> = {
  Active: { tone: "green", icon: <Eye /> },
  Revoked: { tone: "red", icon: <Ban /> },
  Expired: { tone: "slate", icon: <Clock /> },
};
export function GrantBadge({ status, testId }: { status: GrantStatus; testId?: string }) {
  return (
    <Pill tone={GRANT[status].tone} icon={GRANT[status].icon} testId={testId}>
      {status}
    </Pill>
  );
}

const COMP: Record<ComparisonKind, { tone: Tone; icon: ReactNode }> = {
  "Exact file match": { tone: "blue", icon: <Copy /> },
  "Potentially related document": { tone: "amber", icon: <Info /> },
  "Mismatch with issuer record": { tone: "red", icon: <TriangleAlert /> },
};
export function ComparisonBadge({ kind, testId }: { kind: ComparisonKind; testId?: string }) {
  return (
    <Pill tone={COMP[kind].tone} icon={COMP[kind].icon} testId={testId}>
      {kind}
    </Pill>
  );
}

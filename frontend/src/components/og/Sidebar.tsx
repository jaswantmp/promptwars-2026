import { NavLink } from "react-router-dom";
import { Building2, Eye, FileSearch, Files, Flag, History, LayoutDashboard, Scale, Settings, Share2, type LucideIcon } from "lucide-react";
import { useDemo } from "@/state/DemoStore";
import { cn } from "@/lib/utils";

export const NAV: { label: string; path: string; icon: LucideIcon; testId: string }[] = [
  { label: "Overview Dashboard", path: "/", icon: LayoutDashboard, testId: "nav-dashboard" },
  { label: "Offer Analysis", path: "/analysis", icon: FileSearch, testId: "nav-analysis" },
  { label: "Offer Records", path: "/offers", icon: Files, testId: "nav-offers" },
  { label: "Company Verification", path: "/verification", icon: Building2, testId: "nav-verification" },
  { label: "Compensation Sharing", path: "/sharing", icon: Share2, testId: "nav-sharing" },
  { label: "Fraud Reports", path: "/reports", icon: Flag, testId: "nav-reports" },
  { label: "Reviewer Console", path: "/reviewer", icon: Scale, testId: "nav-reviewer" },
  { label: "Activity / Audit Timeline", path: "/activity", icon: History, testId: "nav-activity" },
  { label: "Settings and Demo Data", path: "/settings", icon: Settings, testId: "nav-settings" },
];

const RECIPIENT_NAV = [
  { label: "Recipient Preview", path: "/recipient-preview", icon: Eye, testId: "nav-recipient-preview" },
  { label: "Settings and Demo Data", path: "/settings", icon: Settings, testId: "nav-settings" },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { state } = useDemo();
  const items = state.role === "Recipient Preview" ? RECIPIENT_NAV : NAV;
  const counts: Record<string, number> = {
    "/verification": state.offers.filter((o) => o.issuerStatus === "Pending").length,
    "/reviewer": state.reports.filter((r) => r.status === "Reported" || r.status === "Under review").length,
  };
  return (
    <div className="flex h-full w-full flex-col bg-[#0A1128] text-slate-100">
      <div className="flex h-16 items-center border-b border-[#1E293B] px-4">
        <img
          src="/offer-guard-logo.png"
          alt="OfferGuard AI — Evidence-first offer trust"
          className="h-10 w-auto max-w-full object-contain"
        />
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Main">
        {items.map((n) => (
          <NavLink
            key={n.path}
            to={n.path}
            end={n.path === "/"}
            data-testid={n.testId}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-[13.5px] font-medium transition-colors duration-150",
                isActive ? "bg-[#1E293B] text-white" : "text-slate-400 hover:bg-[#111C3A] hover:text-slate-100",
              )
            }
          >
            <n.icon className="size-4 shrink-0" />
            <span className="flex-1 truncate">{n.label}</span>
            {counts[n.path] ? <span className="rounded-full bg-blue-700/80 px-1.5 text-[11px] font-semibold text-white">{counts[n.path]}</span> : null}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-[#1E293B] p-4 text-[11px] leading-relaxed text-slate-400">
        Demo view: <span className="font-semibold text-slate-200" data-testid="sidebar-role">{state.role}</span>
        <br />
      Backend-connected · AI-assisted verification · Synthetic demo data
      </div>
    </div>
  );
}

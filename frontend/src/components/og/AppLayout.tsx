import { Suspense, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { EyeOff, FlaskConical } from "lucide-react";
import { useDemo } from "@/state/DemoStore";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { EmptyState } from "./Primitives";

export const DEMO_BANNER = "DEMO — Synthetic data, simulated AI and issuer verification.";

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { state, dispatch, dataMode, backendHealth, backendError, authSession, refreshFromBackend } = useDemo();
  const { pathname } = useLocation();
  const recipientOnly =
    state.role === "Recipient Preview" && !pathname.startsWith("/recipient-preview") && !pathname.startsWith("/settings");

  const isRegistered = authSession?.mode === "registered";
  const bannerTone = isRegistered
    ? "border-emerald-200 bg-emerald-50 text-emerald-950"
    : dataMode === "demo-fallback"
      ? "border-amber-200 bg-amber-50 text-amber-950"
      : "border-blue-200 bg-blue-50 text-blue-900";

  const bannerText = isRegistered
    ? `REGISTERED SESSION — ${authSession.user?.email ?? "Authenticated"} (${authSession.user?.role ?? state.role}) · Storage: ${backendHealth?.storageMode ?? "api"}`
    : dataMode === "demo-fallback"
      ? `PUBLIC DEMO — SYNTHETIC DATA ONLY (Local fallback: ${backendError ?? "offline"})`
      : `PUBLIC DEMO — SYNTHETIC DATA ONLY (Backend: ${backendHealth?.storageMode ?? "api"} · DB: ${backendHealth?.database ?? "ok"})`;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <div
        role="status"
        data-testid="demo-banner"
        className={`sticky top-0 z-40 flex h-8 items-center justify-center gap-2 border-b px-4 text-center text-xs font-medium tracking-wide ${bannerTone}`}
      >
        <FlaskConical className="size-3.5 shrink-0" />
        <span className="truncate">{bannerText}</span>
        {dataMode === "demo-fallback" && (
          <button
            type="button"
            onClick={() => void refreshFromBackend()}
            className="ml-1 shrink-0 rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
          >
            Retry
          </button>
        )}
      </div>
      <div className="flex">
        <aside className="sticky top-8 hidden h-[calc(100vh-2rem)] w-64 shrink-0 lg:block">
          <Sidebar />
        </aside>
        <Sheet open={mobileOpen} onOpenChange={(o) => setMobileOpen(o)}>
          <SheetContent side="left" className="w-72 border-0 bg-[#0A1128] p-0" data-testid="mobile-nav">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
        <div className="min-w-0 flex-1">
          <Topbar onMenu={() => setMobileOpen(true)} />
          <main className="mx-auto w-full max-w-[1400px] px-4 py-6 md:px-6 lg:px-8 lg:py-8">
            {recipientOnly ? (
              <EmptyState
                testId="recipient-gate"
                icon={EyeOff}
                title="Hidden in the Recipient Preview view"
                description="Recipients only see what a candidate shares through a grant. Switch back to the Candidate view to use internal pages. This is a demo view, not access control."
                action={
                  <Button data-testid="recipient-gate-switch" onClick={() => dispatch({ type: "SET_ROLE", role: "Candidate" })}>
                    Switch to Candidate view
                  </Button>
                }
              />
            ) : (
              <Suspense
                fallback={
                  <div role="status" aria-live="polite" className="py-16 text-center text-sm text-slate-500">
                    Loading page…
                  </div>
                }
              >
                <Outlet />
              </Suspense>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

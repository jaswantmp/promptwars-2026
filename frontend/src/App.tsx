import { lazy, Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/components/og/AppLayout";
import { Toaster } from "@/components/ui/sonner";
import { useDemo } from "@/state/DemoStore";

const LoginEntry = lazy(() => import("@/pages/LoginEntry"));
const Dashboard = lazy(() => import("@/pages/Dashboard"));
const Analysis = lazy(() => import("@/pages/Analysis"));
const Offers = lazy(() => import("@/pages/Offers"));
const OfferDetail = lazy(() => import("@/pages/OfferDetail"));
const Verification = lazy(() => import("@/pages/Verification"));
const Sharing = lazy(() => import("@/pages/Sharing"));
const Reports = lazy(() => import("@/pages/Reports"));
const Reviewer = lazy(() => import("@/pages/Reviewer"));
const Activity = lazy(() => import("@/pages/Activity"));
const Settings = lazy(() => import("@/pages/Settings"));
const RecipientPreview = lazy(() => import("@/pages/RecipientPreview"));

function EntryGate({ children }: { children: ReactNode }) {
  const { hasEnteredApp, isLoading } = useDemo();
  if (isLoading && !hasEnteredApp) {
    return (
      <div role="status" aria-live="polite" className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-600">
        Loading OfferGuard AI…
      </div>
    );
  }
  if (!hasEnteredApp) {
    return <LoginEntry />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <>
      <Suspense
        fallback={
          <div role="status" aria-live="polite" className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-slate-600">
            Loading OfferGuard AI…
          </div>
        }
      >
        <Routes>
          <Route path="/login" element={<LoginEntry />} />
          <Route
            element={
              <EntryGate>
                <AppLayout />
              </EntryGate>
            }
          >
            <Route path="/" element={<Dashboard />} />
            <Route path="/analysis" element={<Analysis />} />
            <Route path="/offers" element={<Offers />} />
            <Route path="/offers/:offerId" element={<OfferDetail />} />
            <Route path="/verification" element={<Verification />} />
            <Route path="/sharing" element={<Sharing />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/reviewer" element={<Reviewer />} />
            <Route path="/activity" element={<Activity />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route element={<AppLayout />}>
            <Route path="/recipient-preview" element={<RecipientPreview />} />
            <Route path="/recipient-preview/:id" element={<RecipientPreview />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <Toaster />
    </>
  );
}

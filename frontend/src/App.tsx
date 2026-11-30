import { lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/components/og/AppLayout";
import { Toaster } from "@/components/ui/sonner";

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

// All OfferGuard AI routes mount inside AppLayout; no login gate for the demo.
export default function App() {
  return (
    <>
      <Routes>
        <Route element={<AppLayout />}>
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
          <Route path="/recipient-preview" element={<RecipientPreview />} />
          <Route path="/recipient-preview/:id" element={<RecipientPreview />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <Toaster />
    </>
  );
}

import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/components/og/AppLayout";
import { Toaster } from "@/components/ui/sonner";
import Dashboard from "@/pages/Dashboard";
import Analysis from "@/pages/Analysis";
import Offers from "@/pages/Offers";
import OfferDetail from "@/pages/OfferDetail";
import Verification from "@/pages/Verification";
import Sharing from "@/pages/Sharing";
import Reports from "@/pages/Reports";
import Reviewer from "@/pages/Reviewer";
import Activity from "@/pages/Activity";
import Settings from "@/pages/Settings";
import RecipientPreview from "@/pages/RecipientPreview";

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

import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router";
import { Loader2 } from "lucide-react";
import { IN_APP_REPORTS, PARK_ISSUE_URL } from "@/config/features";
import { AuthProvider } from "@/contexts/AuthContext";
import { useAuth } from "@/contexts/useAuth";
import { AppSettingsProvider } from "@/contexts/AppSettingsContext";
import { useAppSettings } from "@/contexts/useAppSettings";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { SiteContentProvider } from "@/contexts/SiteContentContext";
import { useSiteContent } from "@/contexts/useSiteContent";
import { EditorBar } from "@/components/editor/EditorBar";
import { InstallPrompt } from "@/components/InstallPrompt";
import { Analytics } from "@vercel/analytics/react";
import Index from "./pages/Index";
import Parks from "./pages/Parks";
import Map from "./pages/Map";
import Calendar from "./pages/Calendar";
import Report from "./pages/Report";
import Voting from "./pages/Voting";
import AIHelper from "./pages/AIHelper";
import About from "./pages/About";
import Announcements from "./pages/Announcements";
import AdminReports from "./pages/AdminReports";
import SignIn from "./pages/SignIn";
import ForgotPassword from "./pages/ForgotPassword";
import SignUp from "./pages/SignUp";
import AcceptTerms from "./pages/AcceptTerms";
import { PAGES_ALLOWED_BEFORE_TERMS } from "@/config/legal";
import NotFound from "./pages/NotFound";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";

const queryClient = new QueryClient();

function ReportRoute() {
  useEffect(() => {
    if (!IN_APP_REPORTS) {
      window.location.replace(PARK_ISSUE_URL);
    }
  }, []);

  if (!IN_APP_REPORTS) return null;
  return <Report />;
}

function AppRoutes() {
  const { isAdmin, loading: authLoading, needsTermsAcceptance } = useAuth();
  const { maintenanceMode, loading: settingsLoading } = useAppSettings();
  const { ready: contentReady } = useSiteContent();
  const location = useLocation();
  const staffAuthRoute = location.pathname === "/signin" || location.pathname === "/signup";

  // Wait for edited text too, so visitors don't see the old text flash first.
  if (authLoading || settingsLoading || !contentReady) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        <Loader2 className="mr-2 h-6 w-6 animate-spin" />
        Loading…
      </div>
    );
  }

  if (maintenanceMode && !isAdmin && !staffAuthRoute) {
    return <MaintenanceScreen />;
  }

  // New (and existing) accounts accept the terms before using the site.
  if (needsTermsAcceptance && !PAGES_ALLOWED_BEFORE_TERMS.includes(location.pathname)) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/accept-terms?next=${next}`} replace />;
  }

  return (
    <>
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/parks" element={<Parks />} />
      <Route path="/map" element={<Map />} />
      <Route path="/calendar" element={<Calendar />} />
      <Route path="/report" element={<ReportRoute />} />
      <Route path="/voting" element={<Voting />} />
      <Route path="/announcements" element={<Announcements />} />
      <Route path="/admin/reports" element={<AdminReports />} />
      <Route path="/ai-helper" element={<AIHelper />} />
      <Route path="/about" element={<About />} />
      <Route path="/signin" element={<SignIn />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/signup" element={<SignUp />} />
      <Route path="/accept-terms" element={<AcceptTerms />} />
      <Route path="/privacy-policy" element={<PrivacyPolicy />} />
      <Route path="/terms-of-service" element={<TermsOfService />} />
      {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
      <Route path="*" element={<NotFound />} />
    </Routes>
    <EditorBar />
    <InstallPrompt />
    </>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <AppSettingsProvider>
            <SiteContentProvider>
              <AppRoutes />
              <Analytics />
            </SiteContentProvider>
          </AppSettingsProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

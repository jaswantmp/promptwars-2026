import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, FlaskConical, Lock, Scale, ShieldCheck, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useDemo } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/og/Primitives";

export default function LoginEntry() {
  const { authActions, authSession, dataMode, backendHealth } = useDemo();
  const navigate = useNavigate();

  const [tab, setTab] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);

  const demoDisabled = dataMode === "backend" && backendHealth?.demoEnabled === false;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (dataMode === "demo-fallback") {
      setError("Backend is currently unreachable. Registered login requires the FastAPI backend; you can still enter Demo Mode below.");
      return;
    }
    if (!email.trim() || !password) {
      setError("Enter both email and password.");
      return;
    }
    if (tab === "register" && (name.trim().length < 2 || password.length < 8)) {
      setError("Full name (2+ chars) and a password of at least 8 characters are required.");
      return;
    }

    setSubmitting(true);
    try {
      const role =
        tab === "login"
          ? await authActions.login(email.trim(), password)
          : await authActions.register(name.trim(), email.trim(), password);
      toast.success(tab === "login" ? `Signed in as ${role}` : "Candidate account registered");
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnterDemo = async (role: "Candidate" | "Company / HR" | "Reviewer") => {
    setError(null);
    setDemoLoading(role);
    try {
      await authActions.enterDemo(role);
      toast.success(`Entered ${role} Demo Mode`);
      if (role === "Company / HR") navigate("/verification");
      else if (role === "Reviewer") navigate("/reviewer");
      else navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enter Demo Mode.");
    } finally {
      setDemoLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="border-b border-[#1E293B] bg-[#0A1128] px-4 py-4 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <img
            src="/offer-guard-logo.png"
            alt="OfferGuard AI — Evidence-first offer trust"
            className="h-10 w-auto object-contain"
          />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-[#111C3A] px-3 py-1 text-xs font-medium text-slate-200">
            <ShieldCheck className="size-3.5 text-emerald-400" />
            Two independent signals: Issuer Status + AI Risk
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 md:px-6 lg:py-12">
        <div className="mb-8 max-w-3xl">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            Sign in to OfferGuard AI or Explore Demo Mode
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Use a registered account for private, server-validated records, or enter an isolated synthetic demo role immediately without registering.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Section A: Registered Account */}
          <section
            aria-labelledby="registered-heading"
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5"
          >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-700">
              <Lock className="size-3.5" />
              <span>Registered Access</span>
            </div>
            <h2 id="registered-heading" className="mt-1 font-heading text-xl font-bold text-slate-900">
              Registered Account
            </h2>

            {authSession?.authenticated && authSession.user ? (
              <div className="mt-5 space-y-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-sm text-emerald-950">
                  Signed in as <strong>{authSession.user.email}</strong> ({authSession.user.role}).
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => navigate("/")} data-testid="continue-registered-button">
                    Continue to Dashboard
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => void authActions.logout()}
                    data-testid="entry-logout-button"
                  >
                    Sign out
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div role="tablist" aria-label="Account access mode" className="mt-4 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-1">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "login"}
                    data-testid="tab-login"
                    onClick={() => {
                      setTab("login");
                      setError(null);
                    }}
                    className={`rounded-md py-1.5 text-sm font-medium transition-colors ${
                      tab === "login" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "register"}
                    data-testid="tab-register"
                    onClick={() => {
                      setTab("register");
                      setError(null);
                    }}
                    className={`rounded-md py-1.5 text-sm font-medium transition-colors ${
                      tab === "register" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Register Candidate
                  </button>
                </div>

                <div aria-live="polite">
                  {error && (
                    <Notice tone="red" className="mt-4" testId="auth-error-notice">
                      <span role="alert">{error}</span>
                    </Notice>
                  )}
                </div>

                <form onSubmit={(e) => void handleAuthSubmit(e)} className="mt-5 space-y-4">
                  {tab === "register" && (
                    <div>
                      <Label htmlFor="auth-name">Full name</Label>
                      <Input
                        id="auth-name"
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Aarav Kumar"
                        className="mt-1"
                        required
                      />
                    </div>
                  )}

                  <div>
                    <Label htmlFor="auth-email">Email address</Label>
                    <Input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="mt-1"
                      required
                    />
                  </div>

                  <div>
                    <Label htmlFor="auth-password">Password</Label>
                    <Input
                      id="auth-password"
                      type="password"
                      autoComplete={tab === "login" ? "current-password" : "new-password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tab === "register" ? "At least 8 characters" : "Enter your password"}
                      className="mt-1"
                      required
                    />
                  </div>

                  <Button type="submit" disabled={submitting} aria-busy={submitting} className="w-full" data-testid="auth-submit-button">
                    {submitting
                      ? tab === "login"
                        ? "Signing in..."
                        : "Creating Candidate account..."
                      : tab === "login"
                        ? "Log In"
                        : "Create Candidate Account"}
                  </Button>
                </form>

                <p className="mt-4 text-xs leading-relaxed text-slate-500">
                  Public registration creates <strong>Candidate</strong> accounts only. Company / HR and Reviewer accounts use server-provisioned credentials.
                </p>
              </>
            )}
          </section>

          {/* Section B: Explore Demo Mode */}
          <section
            aria-labelledby="demo-heading"
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7"
          >
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-700">
              <FlaskConical className="size-3.5" />
              <span>Synthetic Sandbox</span>
            </div>
            <h2 id="demo-heading" className="mt-1 font-heading text-xl font-bold text-slate-900">
              Explore Demo Mode — No Registration Required
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Choose any role below to explore synthetic offer records immediately. Demo sessions are isolated from registered user accounts.
            </p>

            {demoDisabled ? (
              <Notice tone="amber" className="mt-5">
                Demo Mode is disabled on this server configuration. Sign in with a registered account instead.
              </Notice>
            ) : (
              <div className="mt-5 grid gap-4 sm:grid-cols-1">
                {[
                  {
                    role: "Candidate" as const,
                    title: "Candidate Demo",
                    icon: UserRound,
                    cta: "Enter Candidate Demo",
                    testId: "demo-enter-candidate",
                    bullets: [
                      "Explore sample job offers and offer analysis",
                      "View risk explanations and candidate-facing features",
                      "Exercise candidate-permitted sharing workflows",
                    ],
                  },
                  {
                    role: "Company / HR" as const,
                    title: "Company / HR Demo",
                    icon: Building2,
                    cta: "Enter Company Demo",
                    testId: "demo-enter-company",
                    bullets: [
                      "Explore issuer verification",
                      "Confirm or dispute eligible offer fields",
                      "Access existing company-facing workflows",
                    ],
                  },
                  {
                    role: "Reviewer" as const,
                    title: "Reviewer Demo",
                    icon: Scale,
                    cta: "Enter Reviewer Demo",
                    testId: "demo-enter-reviewer",
                    bullets: [
                      "Explore the reviewer dashboard and review queue",
                      "Test fraud-report review and corroboration/right-of-reply workflow",
                      "Exercise reviewer-permitted actions against synthetic records",
                    ],
                  },
                ].map((card) => (
                  <div
                    key={card.role}
                    className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-blue-300 hover:bg-blue-50/30 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="flex size-8 items-center justify-center rounded-md bg-blue-100 text-blue-800">
                          <card.icon className="size-4" />
                        </span>
                        <h3 className="font-heading text-base font-semibold text-slate-900">{card.title}</h3>
                      </div>
                      <ul className="mt-2 space-y-1 text-xs text-slate-600">
                        {card.bullets.map((b) => (
                          <li key={b}>• {b}</li>
                        ))}
                      </ul>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      data-testid={card.testId}
                      disabled={demoLoading !== null}
                      onClick={() => void handleEnterDemo(card.role)}
                      className="shrink-0 bg-white font-semibold"
                    >
                      {demoLoading === card.role ? "Entering..." : card.cta}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

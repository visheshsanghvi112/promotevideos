"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Briefcase, CheckCircle2, Eye, EyeOff, ShieldCheck, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { Button, cn } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { VeloLogo } from "@/components/velo-logo";

function AuthFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "register"
      ? "register"
      : searchParams.get("tab") === "magic"
        ? "magic"
        : "login";
  const callbackError = searchParams.get("error");
  const referralCode = (searchParams.get("ref") ?? "").trim().toUpperCase();
  const initialRole = searchParams.get("role") === "brand" ? "brand" : "creator";

  const [tab, setTab] = useState<"login" | "register" | "magic">(initialTab);
  const [role, setRole] = useState<"creator" | "brand">(initialRole);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [magicSent, setMagicSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const configured = isSupabaseConfigured();

  function trackAuthEvent(payload: {
    eventType:
      | "login_success"
      | "login_failed"
      | "signup_success"
      | "signup_failed"
      | "magic_link_sent"
      | "oauth_started";
    provider: string;
    email?: string;
    errorMessage?: string;
  }) {
    fetch("/api/logs/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!configured) {
      toast.error("Configure Supabase keys in .env.local first.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      if (tab === "magic") {
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (error) {
          trackAuthEvent({ eventType: "login_failed", provider: "magic_link", email: email.trim(), errorMessage: error.message });
          throw error;
        }
        trackAuthEvent({ eventType: "magic_link_sent", provider: "magic_link", email: email.trim() });
        setMagicSent(true);
        toast.success("Magic link sent — check your inbox.");
      } else if (tab === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          trackAuthEvent({ eventType: "login_failed", provider: "email", email: email.trim(), errorMessage: error.message });
          throw error;
        }
        trackAuthEvent({ eventType: "login_success", provider: "email", email: email.trim() });
        toast.success("Signed in");
        router.push("/");
        router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              username: username.trim().toLowerCase(),
              role,
              ...(referralCode ? { referral_code: referralCode } : {}),
            },
          },
        });
        if (error) {
          trackAuthEvent({ eventType: "signup_failed", provider: "email", email: email.trim(), errorMessage: error.message });
          throw error;
        }
        trackAuthEvent({ eventType: "signup_success", provider: "email", email: email.trim() });
        if (data.session) {
          toast.success("Account created");
          router.push(role === "brand" ? "/brand" : "/");
          router.refresh();
        } else {
          toast.success("Check your email to confirm your account, then sign in.");
          setTab("login");
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    if (!configured) {
      toast.error("Configure Supabase keys in .env.local first.");
      return;
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (supabaseUrl && supabaseAnon) {
      try {
        const settingsRes = await fetch(`${supabaseUrl}/auth/v1/settings`, {
          headers: { apikey: supabaseAnon },
        });
        if (settingsRes.ok) {
          const settings = (await settingsRes.json()) as {
            external?: { google?: boolean };
          };
          if (settings.external?.google === false) {
            toast.error(
              "Google OAuth isn't enabled in Supabase Auth → Providers yet. Sign in with Email/Password or Magic Link, or add your Google Client ID & Secret in Supabase Dashboard."
            );
            return;
          }
        }
      } catch {
        // Fall through to normal OAuth redirect if settings probe fails
      }
    }

    trackAuthEvent({ eventType: "oauth_started", provider: "google" });
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      if (error.message.toLowerCase().includes("provider is not enabled")) {
        toast.error(
          "Google OAuth isn't enabled in Supabase Dashboard yet — use Email/Password or Magic Link."
        );
      } else {
        toast.error(error.message);
      }
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <div className="grid w-full max-w-4xl items-stretch gap-6 lg:grid-cols-12">
        {/* Left Dark Obsidian Editorial Showcase Panel */}
        <div
          className="relative hidden flex-col justify-between overflow-hidden rounded-2xl border border-white/10 p-8 text-white shadow-xl lg:col-span-5 lg:flex"
          style={{
            background:
              "radial-gradient(90% 60% at 15% 10%, rgba(59, 130, 246, 0.28) 0%, transparent 65%), radial-gradient(80% 50% at 90% 90%, rgba(16, 185, 129, 0.16) 0%, transparent 60%), #0B0E17",
          }}
        >
          <div className="space-y-5">
            <Link href="/" className="inline-flex items-center gap-2.5 font-semibold tracking-tight text-white">
              <VeloLogo size={32} />
              <span className="text-lg">Velo</span>
            </Link>
            <h2 className="text-2xl font-semibold tracking-tight leading-snug">
              Transparent payouts for creators. Live ROI for brands.
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Dedicated Creator and Brand workspaces—join CPM campaigns, verify views, moderate clips, and fund or withdraw directly via Razorpay.
            </p>

            {/* Real Platform Verification & Ledger Mechanics Card (Zero Dummy Numbers) */}
            <div className="space-y-3 rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-md">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">
                Verified Infrastructure
              </p>
              <div className="space-y-2.5 text-xs text-slate-200">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>YouTube Data API v3 view sync &amp; Insights Proof moderation</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>Atomic PostgreSQL double-entry escrow &amp; T+7 clearance holds</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>Razorpay Checkout funding + direct Razorpay Creator payouts</span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-white/10 pt-5 text-xs text-slate-300">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Escrow engine
              </span>
              <span className="font-medium text-white">Razorpay + PostgreSQL ACID</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Tracking rails</span>
              <span className="font-medium text-white">YouTube API v3 + IG Proof</span>
            </div>
          </div>
        </div>

        <Card className="w-full p-7 lg:col-span-7">
          <div className="mb-6 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2 font-semibold lg:hidden">
              <VeloLogo size={28} />
              <span>Velo</span>
            </Link>
            <span className="hidden text-xs font-medium text-[var(--text-secondary)] lg:inline">
              Workspace Access
            </span>
            <div className="flex rounded-xl bg-[var(--bg-subtle)] p-0.5">
              {(["login", "register", "magic"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTab(t);
                    setMagicSent(false);
                  }}
                  className={cn(
                    "rounded-lg px-3 py-1 text-xs font-medium capitalize cursor-pointer",
                    tab === t
                      ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                      : "text-[var(--text-secondary)]"
                  )}
                >
                  {t === "magic" ? "Magic link" : t}
                </button>
              ))}
            </div>
          </div>

          <h1 className="text-xl font-semibold tracking-tight">
            {tab === "login"
              ? "Sign in to your workspace"
              : tab === "magic"
                ? "Passwordless sign-in"
                : "Create your Velo account"}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {tab === "login"
              ? "Access your Creator wallet, Brand campaigns, or Admin ledger."
              : tab === "magic"
                ? "We will email you a one-click sign-in link. First-time users choose Creator or Brand right after."
                : "Choose your permanent account role (Creator or Brand Studio)."}
          </p>

          {callbackError && (
            <div className="mt-4 rounded-xl bg-[var(--status-danger-bg)] p-3 text-xs text-[var(--status-danger)]">
              {callbackError}
            </div>
          )}

          {magicSent && tab === "magic" && (
            <div className="mt-4 rounded-xl bg-[var(--status-positive-bg)] p-3 text-xs text-[var(--status-positive)]">
              Magic link sent to <strong>{email}</strong>. Click the link in your email to sign in.
            </div>
          )}

          {referralCode && tab === "register" && (
            <div className="mt-4 rounded-xl border border-[var(--status-positive)]/30 bg-[var(--status-positive-bg)]/60 p-3 text-xs text-[var(--status-positive)]">
              Referral code <strong>{referralCode}</strong> applied — your referrer earns ₹100 once you receive your first verified payout.
            </div>
          )}

          {!configured && (
            <div className="mt-4 rounded-xl bg-[var(--status-warning-bg)] p-3 text-xs text-[var(--status-warning)]">
              Supabase is not connected yet. See <Link href="/setup" className="underline font-semibold">/setup</Link> to paste your free-tier keys.
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {tab === "register" && (
              <>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                    I am joining as
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRole("creator")}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-medium cursor-pointer",
                        role === "creator"
                          ? "border-[var(--accent)] bg-[var(--accent)]/8 text-[var(--text-primary)]"
                          : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                      )}
                    >
                      <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">Creator</p>
                        <p className="text-[11px] text-[var(--text-secondary)]">Post clips &amp; earn</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole("brand")}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border p-3 text-left text-xs font-medium cursor-pointer",
                        role === "brand"
                          ? "border-[var(--accent)] bg-[var(--accent)]/8 text-[var(--text-primary)]"
                          : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                      )}
                    >
                      <Briefcase className="h-4 w-4 text-[var(--accent)]" />
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">Brand</p>
                        <p className="text-[11px] text-[var(--text-secondary)]">Launch campaigns</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-username" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Username
                  </label>
                  <input
                    id="auth-username"
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="creator_handle"
                    pattern="^[a-zA-Z0-9_-]{3,32}$"
                    className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm focus:border-[var(--accent)]"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Email
              </label>
              <input
                id="auth-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm focus:border-[var(--accent)]"
              />
            </div>

            {tab !== "magic" && (
              <div>
                <label htmlFor="auth-password" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={tab === "register" ? "new-password" : "current-password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-3 pr-10 text-sm focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-2.5 cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>
            )}

            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading
                ? "Please wait…"
                : tab === "login"
                  ? "Sign in"
                  : tab === "magic"
                    ? "Send magic link"
                    : "Create account"}
            </Button>
          </form>

          <div className="my-4 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
            <div className="h-px flex-1 bg-[var(--border-hairline)]" />
            <span>or</span>
            <div className="h-px flex-1 bg-[var(--border-hairline)]" />
          </div>

          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full"
            onClick={handleGoogle}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.14 7.21 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.03 14.02A7.22 7.22 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.16l4-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.18 15.3 0 12 0 7.21 0 3.04 2.86 1.03 6.84l4 3.14c.98-2.94 3.73-5.23 6.97-5.23Z"
              />
            </svg>
            Continue with Google
          </Button>

          <p className="mt-5 text-center text-[11px] text-[var(--text-secondary)]">
            By continuing you agree to our{" "}
            <Link href="/terms" className="underline hover:text-[var(--text-primary)]">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline hover:text-[var(--text-primary)]">
              Privacy Policy
            </Link>
            .
          </p>
        </Card>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-canvas)]" />}>
      <AuthFormInner />
    </Suspense>
  );
}

"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Briefcase, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/env";
import { Button, cn } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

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

  const [tab, setTab] = useState<"login" | "register" | "magic">(initialTab);
  const [role, setRole] = useState<"creator" | "brand">("creator");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [magicSent, setMagicSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const configured = isSupabaseConfigured();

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
        if (error) throw error;
        setMagicSent(true);
        toast.success("Magic link sent — check your inbox.");
      } else if (tab === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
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
            },
          },
        });
        if (error) throw error;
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
        {/* Left Credibility & Marketplace Preview Panel */}
        <Card className="hidden flex-col justify-between p-8 lg:col-span-5 lg:flex">
          <div className="space-y-5">
            <Link href="/" className="inline-flex items-center gap-2.5 font-semibold tracking-tight">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)] text-xs font-bold text-white shadow-xs">
                V
              </span>
              <span className="text-lg">Velo</span>
            </Link>
            <h2 className="text-2xl font-semibold tracking-tight leading-snug">
              Transparent payouts for creators. Live ROI for brands.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              One account lets you switch seamlessly between Creator earnings, Brand campaign launches, and Admin ledger verification.
            </p>
          </div>

          <div className="space-y-3 border-t border-[var(--border-hairline)] pt-5 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center justify-between">
              <span>Escrow rails</span>
              <span className="font-medium text-[var(--text-primary)]">Razorpay Test + Double-Entry</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Tracking engines</span>
              <span className="font-medium text-[var(--text-primary)]">YouTube API v3 + IG Proof</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Creator payouts</span>
              <span className="font-medium text-[var(--text-primary)]">UPI / Bank IMPS / USDC</span>
            </div>
          </div>
        </Card>

        <Card className="w-full p-7 lg:col-span-7">
          <div className="mb-6 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2 font-semibold lg:hidden">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent)] text-xs font-bold text-white">
                V
              </span>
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
            ? "We will email you a one-click sign-in link."
            : "Choose your starting role—you can switch workspaces anytime."}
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
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="rohan_clips"
                  pattern="^[a-zA-Z0-9_-]{3,32}$"
                  className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[var(--accent)]"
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
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          {tab !== "magic" && (
            <div>
              <label htmlFor="auth-password" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Password
              </label>
              <input
                id="auth-password"
                name="password"
                type="password"
                autoComplete={tab === "register" ? "new-password" : "current-password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none focus:border-[var(--accent)]"
              />
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading
              ? "Please wait..."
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
          Continue with Google
        </Button>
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

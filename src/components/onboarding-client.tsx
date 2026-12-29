"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Briefcase, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import { Button, cn } from "./ui/button";
import { Card } from "./ui/card";
import { FieldLabel, Input } from "./ui/form";
import { VeloLogo } from "./velo-logo";

export function OnboardingClient({
  displayName,
  email,
}: {
  displayName: string;
  email: string;
}) {
  const router = useRouter();
  const [role, setRole] = useState<"creator" | "brand">("creator");
  const [orgName, setOrgName] = useState(`${displayName} Studio`);
  const [saving, setSaving] = useState(false);

  async function handleFinish(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/auth/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          ...(role === "brand" ? { orgName } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Could not finish workspace setup.");
        return;
      }
      toast.success(role === "brand" ? "Brand workspace activated." : "Creator workspace activated.");
      router.push(role === "brand" ? "/brand" : "/");
      router.refresh();
    } catch {
      toast.error("Failed to save workspace choice.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <Card className="w-full max-w-xl p-6 sm:p-8">
        <div className="flex items-center gap-2.5">
          <VeloLogo size={28} />
          <span className="font-display text-base font-semibold tracking-tight">Velo</span>
        </div>

        <h1 className="mt-5 text-2xl font-semibold tracking-tight">
          Choose your account workspace
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Signed in as <span className="font-medium text-[var(--text-primary)]">{email}</span>. Creator and Brand accounts stay strictly separated to protect campaign funds and payouts.
        </p>

        <form onSubmit={handleFinish} className="mt-6 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setRole("creator")}
              className={cn(
                "flex cursor-pointer flex-col gap-2 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                role === "creator"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
              )}
            >
              <div className="flex items-center justify-between">
                <Sparkles className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                {role === "creator" && <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />}
              </div>
              <div>
                <p className="text-sm font-semibold">Creator Account</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Join campaigns, link YouTube/Instagram pages, submit clips, and withdraw via Razorpay.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setRole("brand")}
              className={cn(
                "flex cursor-pointer flex-col gap-2 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                role === "brand"
                  ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
              )}
            >
              <div className="flex items-center justify-between">
                <Briefcase className="h-5 w-5 text-[var(--accent)]" aria-hidden="true" />
                {role === "brand" && <CheckCircle2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />}
              </div>
              <div>
                <p className="text-sm font-semibold">Brand / Advertiser Account</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Launch CPM campaigns, fund escrow via Razorpay Checkout, review clips, and download GST invoices.
                </p>
              </div>
            </button>
          </div>

          {role === "brand" && (
            <div>
              <FieldLabel htmlFor="onboarding-org">Brand / Organization Name</FieldLabel>
              <Input
                id="onboarding-org"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Acme Consumer Labs"
              />
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-positive)]" aria-hidden="true" />
            <span>
              This choice locks your workspace role for this email. Use a separate email if you ever need both a Creator and Brand account.
            </span>
          </div>

          <Button type="submit" size="lg" className="w-full" disabled={saving}>
            {saving ? "Activating workspace…" : `Continue as ${role === "brand" ? "Brand" : "Creator"}`}
          </Button>
        </form>
      </Card>
    </div>
  );
}

import { CheckCircle2, XCircle } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getViewerSession } from "@/lib/data-service";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const session = await getViewerSession();
  const admin = createAdminSupabase();
  let campaignsCount = 0;
  let storageReady = false;
  if (admin) {
    const [{ count }, { data: buckets }] = await Promise.all([
      admin.from("campaigns").select("id", { count: "exact", head: true }),
      admin.storage.listBuckets(),
    ]);
    campaignsCount = count ?? 0;
    storageReady = Boolean(buckets?.some((b) => b.id === "velo-media"));
  }

  let googleOAuthEnabled = false;
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    try {
      const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY },
        cache: "no-store",
      });
      if (r.ok) {
        const j = (await r.json()) as { external?: { google?: boolean } };
        googleOAuthEnabled = Boolean(j.external?.google);
      }
    } catch {
      googleOAuthEnabled = false;
    }
  }

  const items = [
    {
      name: "Supabase PostgreSQL & Auth",
      ok: session.envStatus.supabase,
      detail: "Connected project URL & anon key (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)",
    },
    {
      name: "Supabase Service Role & Storage (velo-media)",
      ok: session.envStatus.supabaseAdmin && storageReady,
      detail: "Server-only ACID ledger RPCs + KYC/KYB & Insights proof uploads",
    },
    {
      name: "Google OAuth Provider",
      ok: googleOAuthEnabled,
      detail: "One-click sign-in via Supabase Auth → Google Provider",
    },
    {
      name: `Razorpay Standard Checkout (${session.envStatus.razorpayMode === "live" ? "Live" : "Test"} Mode)`,
      ok: session.envStatus.razorpayTest,
      detail: "Brand campaign escrow checkout & HMAC-SHA256 verification",
    },
    {
      name: "Razorpay Webhook Verification Secret",
      ok: session.envStatus.razorpayWebhook,
      detail: "Idempotent webhook replay protection on /api/webhooks/razorpay",
    },
    {
      name: "RazorpayX Automated Creator Payouts",
      ok: session.envStatus.razorpayXPayouts,
      detail: "Optional automated UPI/IMPS disbursal (RAZORPAYX_ACCOUNT_NUMBER); otherwise queued for manual settlement",
    },
    {
      name: "YouTube Data API v3 Key",
      ok: session.envStatus.youtubeApi,
      detail: "Live channel ownership verification & public viewCount syncing",
    },
    {
      name: "Scheduled Cron & Admin Allowlist",
      ok: session.envStatus.cronSecret && session.envStatus.adminConfigured,
      detail: "CRON_SECRET for /api/cron/sync-views + ADMIN_EMAILS for /admin access",
    },
    {
      name: "Transactional Email (Resend)",
      ok: session.envStatus.emailConfigured,
      detail: "Optional RESEND_API_KEY + EMAIL_FROM for email notifications alongside in-app alerts",
    },
  ];

  return (
    <AppShell session={session}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Production Readiness Status</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Live configuration diagnostics for Supabase, Razorpay, YouTube API, Auth, Email, and Admin Ops.
          </p>
        </div>

        <Card className="divide-y divide-[var(--border-hairline)]">
          {items.map((item) => (
            <div key={item.name} className="flex items-start justify-between gap-4 p-4">
              <div>
                <p className="text-sm font-semibold">{item.name}</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.detail}</p>
              </div>
              {item.ok ? (
                <Badge tone="positive">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Ready
                </Badge>
              ) : (
                <Badge tone="warning">
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Pending
                </Badge>
              )}
            </div>
          ))}
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">Marketplace Database Status</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {campaignsCount} live campaign(s) currently in PostgreSQL ·{" "}
                <Link href="/api/health" className="text-[var(--accent)] hover:underline">
                  Inspect /api/health JSON
                </Link>
              </p>
            </div>
            {session.user ? (
              <Link href={session.user.role === "brand" ? "/brand/new" : "/campaigns"}>
                <Button size="sm" variant="outline">
                  {session.user.role === "brand" ? "Launch Campaign" : "Browse Campaigns"}
                </Button>
              </Link>
            ) : (
              <Link href="/auth">
                <Button size="sm">Sign in</Button>
              </Link>
            )}
          </div>
          <ol className="list-decimal space-y-2 border-t border-[var(--border-hairline)] pt-3 pl-5 text-xs text-[var(--text-secondary)]">
            <li>
              When switching to production payments, replace <code className="text-[var(--text-primary)]">rzp_test_</code> keys with live Razorpay keys, set <code className="text-[var(--text-primary)]">NEXT_PUBLIC_APP_URL</code> to your domain, and register <code className="text-[var(--text-primary)]">/api/webhooks/razorpay</code> in Razorpay Dashboard.
            </li>
            <li>
              Add <code className="text-[var(--text-primary)]">RESEND_API_KEY</code> and <code className="text-[var(--text-primary)]">EMAIL_FROM</code> to enable transactional emails for payouts, reviews, KYC/KYB decisions, and support replies.
            </li>
            <li>
              Deploy to Vercel to activate the daily <code className="text-[var(--text-primary)]">/api/cron/sync-views</code> schedule (YouTube sync, T+7 hold release, and 7-day deletion execution).
            </li>
          </ol>
        </Card>
      </div>
    </AppShell>
  );
}

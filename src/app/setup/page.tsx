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

  const items = [
    {
      name: "Supabase Project URL & Anon Key",
      ok: session.envStatus.supabase,
      detail: "Free Tier PostgreSQL, Auth, and Storage (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)",
    },
    {
      name: "Supabase Service Role Key & Storage (velo-media)",
      ok: session.envStatus.supabaseAdmin && storageReady,
      detail: "Server-only ACID ledger RPCs + brand/creator Insights proof uploads",
    },
    {
      name: "Razorpay Test API Keys",
      ok: session.envStatus.razorpayTest,
      detail: "Test Mode campaign escrow checkout & HMAC verification (NEXT_PUBLIC_RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET)",
    },
    {
      name: "Razorpay Webhook Verification Secret",
      ok: session.envStatus.razorpayWebhook,
      detail: "Idempotent webhook replay check on /api/webhooks/razorpay (RAZORPAY_WEBHOOK_SECRET)",
    },
    {
      name: "YouTube Data API v3 Key",
      ok: session.envStatus.youtubeApi,
      detail: "Live public viewCount fetching (10,000 free units/day)",
    },
    {
      name: "Scheduled View Sync & Instagram Proof Flow",
      ok: session.envStatus.cronSecret,
      detail: "Vercel daily cron + Brand/Admin Insights Proof verification queue",
    },
  ];

  return (
    <AppShell session={session}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Free-Tier Prototype Setup</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Live environment status for your local Next.js + Supabase Free + Razorpay Test Mode connection.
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
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Connected
                </Badge>
              ) : (
                <Badge tone="warning">
                  <XCircle className="h-3.5 w-3.5" />
                  Not set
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
              campaignsCount === 0 ? (
                <Link href="/brand/new">
                  <Button size="sm">Launch First Campaign</Button>
                </Link>
              ) : (
                <Link href="/campaigns">
                  <Button size="sm" variant="outline">Browse Campaigns</Button>
                </Link>
              )
            ) : (
              <Link href="/auth">
                <Button size="sm">Sign in to Launch</Button>
              </Link>
            )}
          </div>
          <ol className="list-decimal space-y-2 border-t border-[var(--border-hairline)] pt-3 pl-5 text-xs text-[var(--text-secondary)]">
            <li>
              Sign in via Email/Password or Magic Link at <code className="text-[var(--text-primary)]">/auth</code> (enable Google provider in Supabase Dashboard anytime).
            </li>
            <li>
              Create or seed campaigns, fund escrow with Razorpay Test Mode, and submit YouTube Shorts or Instagram Reels with Insights Proof.
            </li>
            <li>
              When deploying to Vercel, copy these environment variables + register <code className="text-[var(--text-primary)]">RAZORPAY_WEBHOOK_SECRET</code> in Razorpay Dashboard Webhooks.
            </li>
          </ol>
        </Card>
      </div>
    </AppShell>
  );
}

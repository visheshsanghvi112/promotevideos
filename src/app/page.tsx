import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Eye, Sparkles, TrendingUp, Video } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { CampaignCard } from "@/components/campaign-card";
import { PerformanceChart } from "@/components/performance-chart";
import { SeedButton } from "@/components/seed-button";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getViewerSession, listPublicCampaigns } from "@/lib/data-service";
import { DEMO_CHART_SERIES } from "@/lib/demo-data";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [session, campaigns] = await Promise.all([
    getViewerSession(),
    listPublicCampaigns(),
  ]);

  const creatorStats = {
    totalViews: 0,
    approvedSubs: 0,
    pendingSubs: 0,
    deniedSubs: 0,
    socialCount: 0,
  };

  if (session.user && session.mode === "live") {
    const supabase = await createServerSupabase();
    if (supabase) {
      const [{ data: subs }, { count: socialCount }] = await Promise.all([
        supabase
          .from("content_submissions")
          .select("status, current_views")
          .eq("user_id", session.user.id),
        supabase
          .from("social_accounts")
          .select("id", { count: "exact", head: true })
          .eq("user_id", session.user.id),
      ]);

      for (const s of subs ?? []) {
        creatorStats.totalViews += Number(s.current_views ?? 0);
        if (["approved", "tracking", "completed"].includes(s.status)) creatorStats.approvedSubs += 1;
        else if (s.status === "pending_review") creatorStats.pendingSubs += 1;
        else if (s.status === "denied") creatorStats.deniedSubs += 1;
      }
      creatorStats.socialCount = socialCount ?? 0;
    }
  }

  return (
    <AppShell session={session}>
      <div className="space-y-8">
        {session.user ? (
          /* Authenticated Creator Overview */
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">
                  Welcome back, {session.user.displayName}
                </h1>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Track your verified views, pending hold releases, and active campaign payouts.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {campaigns.length === 0 && <SeedButton />}
                <Link href="/campaigns">
                  <Button variant="primary">Explore campaigns</Button>
                </Link>
              </div>
            </div>

            {creatorStats.socialCount === 0 && (
              <Card className="flex flex-wrap items-center justify-between gap-4 border-[var(--accent)]/30 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)]/12 text-[var(--accent)]">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Connect a social account to start earning</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Verify your YouTube, Instagram, TikTok, or LinkedIn page with a bio code in 30 seconds.
                    </p>
                  </div>
                </div>
                <Link href="/settings">
                  <Button size="sm" variant="primary">
                    Connect account
                  </Button>
                </Link>
              </Card>
            )}

            {/* 4 Key KPI Cards answering all creator financial questions */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Available to withdraw</span>
                  <CheckCircle2 className="h-4 w-4 text-[var(--status-positive)]" />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {formatMoney(session.wallet.availableMinor, "INR")}
                </p>
                <Link href="/wallet" className="mt-2 inline-block text-xs font-medium text-[var(--accent)]">
                  Open wallet &amp; payout settings
                </Link>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Pending hold (T+7)</span>
                  <Clock className="h-4 w-4 text-[var(--status-warning)]" />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {formatMoney(session.wallet.pendingMinor, "INR")}
                </p>
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  Clears automatically after 7-day verification hold
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Verified views</span>
                  <Eye className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {formatCompactNumber(creatorStats.totalViews)}
                </p>
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  Across {creatorStats.socialCount} connected social page(s)
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Submissions</span>
                  <Video className="h-4 w-4 text-[var(--text-secondary)]" />
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {creatorStats.approvedSubs + creatorStats.pendingSubs + creatorStats.deniedSubs}
                </p>
                <div className="mt-2 flex items-center gap-2 text-xs tabular-nums">
                  <Badge tone="positive">{creatorStats.approvedSubs} approved</Badge>
                  <Badge tone="warning">{creatorStats.pendingSubs} pending</Badge>
                </div>
              </Card>
            </div>

            {/* 7-Day Performance Chart */}
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">7-Day Verified Reach Trend</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Cumulative view velocity tracked across snapshots
                  </p>
                </div>
                <Badge tone="accent">
                  <TrendingUp className="h-3.5 w-3.5" />
                  Live snapshot curve
                </Badge>
              </div>
              <PerformanceChart data={DEMO_CHART_SERIES} />
            </Card>
          </section>
        ) : (
          /* Public Visitor Hero */
          <section className="rounded-3xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-7 shadow-[var(--shadow-card)] sm:p-10">
            <div className="max-w-2xl space-y-4">
              <Badge tone="accent">Creator &amp; Brand Distribution Marketplace</Badge>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                Turn authentic short-form &amp; B2B reach into transparent payouts.
              </h1>
              <p className="text-base leading-relaxed text-[var(--text-secondary)]">
                Brands fund verified escrow budgets in minutes with Razorpay Test Mode and review clips in one inbox. Creators see exact rules, caps, and remaining pools before joining—and withdraw via UPI, bank transfer, or USDC.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link href="/auth?tab=register">
                  <Button size="lg" variant="primary">
                    Start as Creator
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/brand/new">
                  <Button size="lg" variant="outline">
                    Launch a Brand Campaign
                  </Button>
                </Link>
                <Link href="/campaigns">
                  <Button size="lg" variant="ghost">
                    Browse {campaigns.length} Live Campaigns
                  </Button>
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Active Campaigns Grid */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Active Campaigns</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Transparent CPM &amp; hybrid pools with upfront eligibility and remaining budget visibility
              </p>
            </div>
            <Link
              href="/campaigns"
              className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] hover:underline"
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {campaigns.length === 0 ? (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium">No campaigns in your Supabase database yet.</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Click below to seed 3 sample campaigns or launch your own in Brand Studio.
              </p>
              <div className="mt-4 flex justify-center gap-3">
                <SeedButton />
                <Link href="/brand/new">
                  <Button variant="outline">Launch campaign</Button>
                </Link>
              </div>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {campaigns.slice(0, 6).map((c) => (
                <CampaignCard key={c.id} campaign={c} />
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

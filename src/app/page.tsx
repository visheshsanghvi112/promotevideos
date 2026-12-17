import Link from "next/link";
import { AlertCircle, ArrowRight, Briefcase, Camera, CheckCircle2, Clock, Eye, ShieldCheck, Sparkles, TrendingUp, Video, Zap } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { CampaignCard } from "@/components/campaign-card";
import { HeroPayoutSimulator } from "@/components/hero-payout-simulator";
import { PerformanceChart } from "@/components/performance-chart";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getViewerSession, listPublicCampaigns } from "@/lib/data-service";
import { buildSevenDaySeries, formatCompactNumber, formatMoney, getDaysAgoIso } from "@/lib/format";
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
    needsProofCount: 0,
    socialCount: 0,
  };
  let topClips: {
    id: string;
    platform: string;
    title: string;
    postUrl: string;
    views: number;
    accruedMinor: number;
  }[] = [];
  let chartSeries = buildSevenDaySeries([]);

  if (session.user && session.mode === "live") {
    const supabase = await createServerSupabase();
    if (supabase) {
      const [{ data: subs }, { count: socialCount }] = await Promise.all([
        supabase
          .from("content_submissions")
          .select("id, platform, title, post_url, status, current_views, accrued_minor, proof_screenshot_url")
          .eq("user_id", session.user.id)
          .order("current_views", { ascending: false }),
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

        if (
          s.platform !== "youtube" &&
          ["pending_review", "approved", "tracking"].includes(s.status) &&
          !s.proof_screenshot_url
        ) {
          creatorStats.needsProofCount += 1;
        }
      }
      creatorStats.socialCount = socialCount ?? 0;

      topClips = (subs ?? []).slice(0, 3).map((s) => ({
        id: s.id,
        platform: s.platform,
        title: s.title ?? "Clip",
        postUrl: s.post_url,
        views: Number(s.current_views ?? 0),
        accruedMinor: Number(s.accrued_minor ?? 0),
      }));

      const subIds = (subs ?? []).map((s) => s.id);
      if (subIds.length > 0) {
        const sevenDaysAgo = getDaysAgoIso(7);
        const { data: snaps } = await supabase
          .from("view_snapshots")
          .select("captured_at, views, accrued_delta_minor")
          .in("submission_id", subIds)
          .gte("captured_at", sevenDaysAgo)
          .order("captured_at", { ascending: true });
        chartSeries = buildSevenDaySeries(snaps ?? [], creatorStats.totalViews);
      } else {
        chartSeries = buildSevenDaySeries([], creatorStats.totalViews);
      }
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
              <Card interactive className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Available to withdraw</span>
                  <CheckCircle2 className="h-4 w-4 text-[var(--status-positive)]" />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {formatMoney(session.wallet.availableMinor, "INR")}
                </p>
                <Link href="/wallet" className="mt-2 inline-block text-xs font-medium text-[var(--accent)] hover:underline">
                  Open wallet &amp; payout rails
                </Link>
              </Card>

              <Card interactive className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Pending hold (T+7)</span>
                  <Clock className="h-4 w-4 text-[var(--status-warning)]" />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {formatMoney(session.wallet.pendingMinor, "INR")}
                </p>
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  Clears automatically after 7-day verification hold
                </p>
              </Card>

              <Card interactive className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Verified views</span>
                  <Eye className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {formatCompactNumber(creatorStats.totalViews)}
                </p>
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  Across {creatorStats.socialCount} connected social page(s)
                </p>
              </Card>

              <Card interactive className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Submissions</span>
                  <Video className="h-4 w-4 text-[var(--text-secondary)]" />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {creatorStats.approvedSubs + creatorStats.pendingSubs + creatorStats.deniedSubs}
                </p>
                <div className="mt-2 flex items-center gap-2 text-xs tabular-nums">
                  <Badge tone="positive">{creatorStats.approvedSubs} approved</Badge>
                  <Badge tone="warning">{creatorStats.pendingSubs} pending</Badge>
                </div>
              </Card>
            </div>

            {/* Needs Attention Alerts */}
            {(creatorStats.needsProofCount > 0 || creatorStats.deniedSubs > 0 || session.wallet.availableMinor >= 50000) && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {creatorStats.needsProofCount > 0 && (
                  <Card className="flex items-center justify-between gap-3 border-[var(--status-warning)]/30 p-4">
                    <div className="flex items-center gap-3">
                      <Camera className="h-4 w-4 shrink-0 text-[var(--status-warning)]" />
                      <div>
                        <p className="text-xs font-semibold">
                          {creatorStats.needsProofCount} clip(s) missing Insights Proof
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Upload Reel screenshot to accrue views
                        </p>
                      </div>
                    </div>
                    <Link href="/my-campaigns">
                      <Button size="sm" variant="outline">Upload</Button>
                    </Link>
                  </Card>
                )}
                {creatorStats.deniedSubs > 0 && (
                  <Card className="flex items-center justify-between gap-3 border-[var(--status-danger)]/30 p-4">
                    <div className="flex items-center gap-3">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[var(--status-danger)]" />
                      <div>
                        <p className="text-xs font-semibold">
                          {creatorStats.deniedSubs} denied submission(s)
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Review reason or submit appeal
                        </p>
                      </div>
                    </div>
                    <Link href="/my-campaigns">
                      <Button size="sm" variant="outline">Review</Button>
                    </Link>
                  </Card>
                )}
                {session.wallet.availableMinor >= 50000 && (
                  <Card className="flex items-center justify-between gap-3 border-[var(--status-positive)]/30 p-4">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-positive)]" />
                      <div>
                        <p className="text-xs font-semibold">
                          {formatMoney(session.wallet.availableMinor, "INR")} ready to withdraw
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          UPI, Bank IMPS, or Test USDC
                        </p>
                      </div>
                    </div>
                    <Link href="/wallet">
                      <Button size="sm">Withdraw</Button>
                    </Link>
                  </Card>
                )}
              </div>
            )}

            {/* 7-Day Performance Chart + Top Clips */}
            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="p-5 lg:col-span-2">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold">7-Day Verified Reach Trend</h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Live cumulative views tracked from your database snapshots
                    </p>
                  </div>
                  <Badge tone="accent">
                    <TrendingUp className="h-3.5 w-3.5" />
                    Real snapshot curve
                  </Badge>
                </div>
                <PerformanceChart data={chartSeries} />
              </Card>

              <Card className="flex flex-col justify-between p-5">
                <div>
                  <h2 className="text-base font-semibold">Top Performing Clips</h2>
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    Ranked by verified views
                  </p>
                  {topClips.length === 0 ? (
                    <p className="mt-6 text-xs text-[var(--text-secondary)]">
                      Join a campaign and submit your first clip to see live per-clip earnings here.
                    </p>
                  ) : (
                    <div className="mt-4 divide-y divide-[var(--border-hairline)]">
                      {topClips.map((clip) => (
                        <div key={clip.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                          <div className="min-w-0">
                            <a
                              href={clip.postUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="block truncate font-medium hover:text-[var(--accent)]"
                            >
                              {clip.title}
                            </a>
                            <span className="uppercase text-[10px] text-[var(--text-secondary)]">
                              {clip.platform} · {formatCompactNumber(clip.views)} views
                            </span>
                          </div>
                          <span className="shrink-0 font-semibold tabular-nums text-[var(--status-positive)]">
                            {formatMoney(clip.accruedMinor, "INR")}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <Link href="/my-campaigns" className="mt-4 inline-block text-xs font-medium text-[var(--accent)] hover:underline">
                  Manage all submissions &rarr;
                </Link>
              </Card>
            </div>
          </section>
        ) : (
          /* Public Visitor Open Editorial Hero + Interactive Payout Calculator */
          <section className="space-y-10">
            <div className="grid items-center gap-10 py-2 sm:py-4 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                <Badge tone="accent">
                  <Zap className="h-3 w-3" />
                  Escrow-Backed Creator &amp; Brand Marketplace
                </Badge>
                <h1 className="text-4xl font-semibold tracking-[-0.035em] leading-[1.06] sm:text-5xl">
                  Turn authentic reach into verified, escrow-backed payouts.
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
                  Brands fund transparent escrow pools in two minutes via Razorpay Checkout and review clips in one inbox. Creators see exact rules, view floors, and caps upfront—then withdraw via UPI, IMPS, or USDC.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link href="/auth?tab=register">
                    <Button size="md" variant="primary" className="h-11 px-5">
                      Start as Creator
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                  <Link href="/brand/new">
                    <Button size="md" variant="outline" className="h-11 px-5">
                      Launch Campaign
                    </Button>
                  </Link>
                  <Link href="/campaigns">
                    <Button size="md" variant="ghost" className="h-11 px-4">
                      Browse Pools ({campaigns.length})
                    </Button>
                  </Link>
                </div>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--border-hairline)] pt-5 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-positive)]" />
                    Double-entry PostgreSQL ledger
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                    YouTube Data API v3 + IG Proof
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="h-3.5 w-3.5 text-[var(--text-primary)]" />
                    GST invoicing &amp; unspent refunds
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5">
                <HeroPayoutSimulator />
              </div>
            </div>

            {/* Two-Sided Architecture Bento */}
            <div className="grid gap-4 md:grid-cols-2">
              <Card interactive className="p-6">
                <div className="flex items-center justify-between">
                  <Badge tone="accent">For Creators &amp; Clip Operators</Badge>
                  <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <h2 className="mt-3 text-lg font-semibold tracking-tight">
                  No hidden rules. Predictable CPM &amp; hybrid payouts.
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Inspect minimum view thresholds, follower gates, remaining campaign escrow, and attribution links before joining—then track every accrual entry in your wallet ledger.
                </p>
              </Card>
              <Card interactive className="p-6">
                <div className="flex items-center justify-between">
                  <Badge tone="positive">For Growth &amp; Brand Teams</Badge>
                  <Briefcase className="h-4 w-4 text-[var(--status-positive)]" />
                </div>
                <h2 className="mt-3 text-lg font-semibold tracking-tight">
                  Self-serve escrow, bulk clip review, and live ROI telemetry.
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Launch campaigns in minutes, bulk-approve verified clips, inspect creator Insights screenshots, track click attribution, and refund unspent budget anytime.
                </p>
              </Card>
            </div>
          </section>
        )}

        {/* Active Campaigns Grid (live Supabase pools only) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Active Campaigns</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Transparent CPM &amp; hybrid pools with upfront eligibility and remaining escrow visibility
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
            <Card className="flex flex-col items-center justify-between gap-4 p-8 text-center sm:flex-row sm:text-left">
              <div className="space-y-1">
                <h3 className="text-base font-semibold">No live campaigns open yet</h3>
                <p className="max-w-lg text-xs text-[var(--text-secondary)]">
                  Live campaigns appear here immediately once a brand funds an escrow pool via Razorpay Checkout or activates an invite-only brief.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                <Link href="/brand/new">
                  <Button size="sm" variant="primary">Launch First Campaign</Button>
                </Link>
                <Link href="/auth?tab=register">
                  <Button size="sm" variant="outline">Join as Creator</Button>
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

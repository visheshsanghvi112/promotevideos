import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  MousePointerClick,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Video,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { CampaignCard } from "@/components/campaign-card";
import { HeroPayoutSimulator } from "@/components/hero-payout-simulator";
import { PerformanceChart } from "@/components/performance-chart";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { getViewerSession, listPublicCampaigns } from "@/lib/data-service";
import { buildSevenDaySeries, formatCompactNumber, formatMoney, getDaysAgoIso } from "@/lib/format";
import { createAdminSupabase, createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [session, campaigns] = await Promise.all([
    getViewerSession(),
    listPublicCampaigns(),
  ]);

  if (session.user && !session.user.onboardingCompleted) {
    redirect("/onboarding");
  }

  const isBrand = session.user?.role === "brand";

  // Brand Overview Command Center Metrics
  const brandStats = {
    activeCampaigns: 0,
    totalRemainingMinor: 0,
    totalSpendMinor: 0,
    pendingReviews: 0,
    totalClicks: 0,
  };
  let brandCampaigns: {
    id: string;
    title: string;
    status: string;
    remainingMinor: number;
    fundedMinor: number;
    pendingCount: number;
  }[] = [];

  if (session.user && isBrand && session.mode === "live") {
    const admin = createAdminSupabase();
    if (admin) {
      const { data: memberships } = await admin
        .from("org_members")
        .select("org_id")
        .eq("user_id", session.user.id);
      const orgIds = (memberships ?? []).map((m) => m.org_id);
      if (orgIds.length > 0) {
        const { data: rows } = await admin
          .from("campaigns")
          .select("id, title, status, campaign_budgets(funded_pool_minor, remaining_pool_minor, accrued_minor)")
          .in("org_id", orgIds)
          .order("created_at", { ascending: false });

        const campIds = (rows ?? []).map((r) => r.id);
        const [{ data: pendingSubs }, { data: clicks }] = await Promise.all([
          campIds.length
            ? admin
                .from("content_submissions")
                .select("campaign_id")
                .in("campaign_id", campIds)
                .eq("status", "pending_review")
            : Promise.resolve({ data: [] as { campaign_id: string }[] }),
          campIds.length
            ? admin.from("tracking_links").select("clicks_count").in("campaign_id", campIds)
            : Promise.resolve({ data: [] as { clicks_count: number }[] }),
        ]);

        const pendingMap = new Map<string, number>();
        for (const s of pendingSubs ?? []) {
          pendingMap.set(s.campaign_id, (pendingMap.get(s.campaign_id) ?? 0) + 1);
        }
        brandStats.pendingReviews = (pendingSubs ?? []).length;
        brandStats.totalClicks = (clicks ?? []).reduce(
          (sum, t) => sum + Number(t.clicks_count ?? 0),
          0
        );

        brandCampaigns = (rows ?? []).map((r) => {
          const b = Array.isArray(r.campaign_budgets) ? r.campaign_budgets[0] : r.campaign_budgets;
          const remaining = Number(b?.remaining_pool_minor ?? 0);
          const funded = Number(b?.funded_pool_minor ?? 0);
          const accrued = Number(b?.accrued_minor ?? 0);
          if (r.status === "active") brandStats.activeCampaigns += 1;
          brandStats.totalRemainingMinor += remaining;
          brandStats.totalSpendMinor += accrued;
          return {
            id: r.id,
            title: r.title,
            status: r.status,
            remainingMinor: remaining,
            fundedMinor: funded,
            pendingCount: pendingMap.get(r.id) ?? 0,
          };
        });
      }
    }
  }

  // Creator Overview Metrics (skipped completely for Brand accounts)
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

  if (session.user && !isBrand && session.mode === "live") {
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
        {session.user && isBrand ? (
          /* Authenticated Brand Command Center (Zero Creator Earnings / Withdraw Clutter) */
          <section className="space-y-6">
            <PageHeader
              title={`Brand Workspace — ${session.user.displayName}`}
              subtitle="Fund campaign escrow via Razorpay Checkout, moderate creator clips, and monitor live ROI."
              actions={
                <>
                  <Link href="/brand">
                    <Button variant="outline">Brand Studio</Button>
                  </Link>
                  <Link href="/brand/new">
                    <Button variant="primary">
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Launch Campaign
                    </Button>
                  </Link>
                </>
              }
            />

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Active Escrow Balance</span>
                  <ShieldCheck className="h-4 w-4 text-[var(--status-positive)]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {formatMoney(brandStats.totalRemainingMinor, "INR")}
                </p>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                  Across {brandStats.activeCampaigns} live campaign(s)
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Total Creator Spend</span>
                  <TrendingUp className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {formatMoney(brandStats.totalSpendMinor, "INR")}
                </p>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                  Settled by verified views
                </p>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Pending Clip Reviews</span>
                  <Clock className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {brandStats.pendingReviews}
                </p>
                <Link href="/brand" className="mt-1.5 inline-block text-xs font-medium text-[var(--accent)] hover:underline">
                  Open moderation queue
                </Link>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Attribution Clicks</span>
                  <MousePointerClick className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {formatCompactNumber(brandStats.totalClicks)}
                </p>
                <p className="mt-1.5 text-xs text-[var(--text-secondary)]">Tracked creator UTM traffic</p>
              </Card>
            </div>

            {brandCampaigns.length === 0 ? (
              <Card className="flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-semibold">Launch your first Razorpay-funded campaign</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Configure CPM rates, view floors, and required tags—then activate via Razorpay Checkout.
                  </p>
                </div>
                <Link href="/brand/new">
                  <Button size="md" variant="primary">Launch Campaign</Button>
                </Link>
              </Card>
            ) : (
              <Card className="p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold">Your Brand Campaigns ({brandCampaigns.length})</h2>
                  <Link href="/brand" className="text-xs font-medium text-[var(--accent)] hover:underline">
                    Manage all
                  </Link>
                </div>
                <div className="divide-y divide-[var(--border-hairline)]">
                  {brandCampaigns.slice(0, 5).map((c) => (
                    <div key={c.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <Link href={`/brand/campaigns/${c.id}`} className="truncate text-sm font-semibold hover:text-[var(--accent)]">
                          {c.title}
                        </Link>
                        <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                          {formatMoney(c.remainingMinor, "INR")} left of {formatMoney(c.fundedMinor, "INR")}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {c.pendingCount > 0 && (
                          <Badge tone="warning">{c.pendingCount} pending review</Badge>
                        )}
                        <Badge className="capitalize" tone={c.status === "active" ? "positive" : "neutral"}>
                          {c.status.replace("_", " ")}
                        </Badge>
                        <Link href={`/brand/campaigns/${c.id}`}>
                          <Button size="sm" variant="outline">Manage</Button>
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </section>
        ) : session.user ? (
          /* Authenticated Creator Overview */
          <section className="space-y-5">
            <PageHeader
              title={`Welcome back, ${session.user.displayName}`}
              subtitle="Track your verified views, pending hold releases, and active Razorpay payouts."
              actions={
                <Link href="/campaigns">
                  <Button variant="primary">Explore campaigns</Button>
                </Link>
              }
            />

            {creatorStats.socialCount === 0 && (
              <Card className="flex flex-col items-start justify-between gap-4 border-[var(--accent)]/30 p-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)]/12 text-[var(--accent)]">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">Connect a social account to start earning</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Verify your YouTube, Instagram, TikTok, or LinkedIn page with a bio code in 30 seconds.
                    </p>
                  </div>
                </div>
                <Link href="/settings" className="w-full sm:w-auto">
                  <Button size="sm" variant="primary" className="w-full sm:w-auto">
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
                  <CheckCircle2 className="h-4 w-4 text-[var(--status-positive)]" aria-hidden="true" />
                </div>
                <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
                  {formatMoney(session.wallet.availableMinor, "INR")}
                </p>
                <Link href="/wallet" className="mt-2 inline-block text-xs font-medium text-[var(--accent)] hover:underline">
                  Withdraw via Razorpay
                </Link>
              </Card>

              <Card interactive className="p-5">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>Pending hold (T+7)</span>
                  <Clock className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />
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
                  <Eye className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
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
                  <Video className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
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
                    <div className="flex min-w-0 items-center gap-3">
                      <Camera className="h-4 w-4 shrink-0 text-[var(--status-warning)]" aria-hidden="true" />
                      <div className="min-w-0">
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
                    <div className="flex min-w-0 items-center gap-3">
                      <AlertCircle className="h-4 w-4 shrink-0 text-[var(--status-danger)]" aria-hidden="true" />
                      <div className="min-w-0">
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
                    <div className="flex min-w-0 items-center gap-3">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-positive)]" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">
                          {formatMoney(session.wallet.availableMinor, "INR")} ready to withdraw
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Direct via Razorpay (UPI / IMPS)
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
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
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
                            <span className="text-[10px] uppercase text-[var(--text-secondary)]">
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
                  <Zap className="h-3 w-3" aria-hidden="true" />
                  Escrow-Backed Creator &amp; Brand Marketplace
                </Badge>
                <h1 className="text-4xl font-semibold tracking-[-0.035em] leading-[1.06] sm:text-5xl">
                  Turn authentic reach into verified, escrow-backed payouts.
                </h1>
                <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
                  Brands fund transparent escrow pools directly via Razorpay Checkout and review clips in one inbox. Creators see exact rules, view floors, and caps upfront—then withdraw directly via Razorpay.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link href="/auth?tab=register">
                    <Button size="lg" variant="primary">
                      Start as Creator
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </Link>
                  <Link href="/auth?tab=register">
                    <Button size="lg" variant="outline">
                      Register as Brand
                    </Button>
                  </Link>
                  <Link href="/campaigns">
                    <Button size="lg" variant="ghost">
                      Browse Pools ({campaigns.length})
                    </Button>
                  </Link>
                </div>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[var(--border-hairline)] pt-5 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-positive)]" aria-hidden="true" />
                    Double-entry PostgreSQL ledger
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                    YouTube Data API v3 + IG Proof
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="h-3.5 w-3.5 text-[var(--text-primary)]" aria-hidden="true" />
                    Direct Razorpay In &amp; Out
                  </span>
                </div>
              </div>

              <div className="lg:col-span-5">
                <HeroPayoutSimulator />
              </div>
            </div>

            {/* Quiet Editorial Two-Sided Architecture Strip */}
            <div className="grid gap-8 border-t border-[var(--border-hairline)] pt-8 md:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--accent)]">
                  For Creators &amp; Clip Operators
                </p>
                <h2 className="text-lg font-semibold tracking-tight">
                  Predictable CPM &amp; hybrid payouts with zero hidden deductions.
                </h2>
                <p className="max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
                  Inspect minimum view thresholds, follower gates, remaining campaign escrow, and attribution links before joining—then withdraw verified earnings directly through Razorpay.
                </p>
              </div>
              <div className="space-y-2 border-t border-[var(--border-hairline)] pt-6 md:border-l md:border-t-0 md:pl-8 md:pt-0">
                <p className="text-xs font-semibold text-[var(--status-positive)]">
                  For Growth &amp; Brand Teams
                </p>
                <h2 className="text-lg font-semibold tracking-tight">
                  Self-serve escrow, bulk clip review, and live ROI telemetry.
                </h2>
                <p className="max-w-lg text-sm leading-relaxed text-[var(--text-secondary)]">
                  Fund campaigns directly via Razorpay Checkout, bulk-approve verified clips, inspect creator Insights screenshots, track click attribution, and refund unspent budget anytime.
                </p>
              </div>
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
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          {campaigns.length === 0 ? (
            <Card className="flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center sm:p-8">
              <div className="space-y-1">
                <h3 className="text-base font-semibold">No live campaigns open yet</h3>
                <p className="max-w-lg text-xs text-[var(--text-secondary)]">
                  Live campaigns appear here immediately once a brand funds an escrow pool via Razorpay Checkout or activates an invite-only brief.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                <Link href={isBrand ? "/brand/new" : "/auth?tab=register"}>
                  <Button size="sm" variant="primary">
                    {isBrand ? "Launch First Campaign" : "Join Marketplace"}
                  </Button>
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

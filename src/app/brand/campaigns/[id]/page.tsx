import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { BrandModerationClient } from "@/components/brand-moderation-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RoleRestrictedCard } from "@/components/ui/role-restricted-card";
import { getViewerSession } from "@/lib/data-service";
import { buildSevenDaySeries, getDaysAgoIso } from "@/lib/format";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function BrandCampaignManagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getViewerSession();

  if (session.user && !session.user.onboardingCompleted) {
    redirect("/onboarding");
  }

  if (session.user && session.user.role === "creator") {
    return (
      <AppShell session={session}>
        <RoleRestrictedCard requiredRole="brand" currentRole="creator" />
      </AppShell>
    );
  }

  if (!session.user || session.mode !== "live") {
    return (
      <AppShell session={session}>
        <Card className="p-8 text-center">
          <p className="text-sm font-medium">Sign in to moderate campaign submissions.</p>
          <Link href="/auth" className="mt-4 inline-block">
            <Button>Sign in</Button>
          </Link>
        </Card>
      </AppShell>
    );
  }

  const admin = createAdminSupabase();
  if (!admin) notFound();

  const [{ data: campaign }, { data: submissions }, { data: appeals }, { data: paidOrders }, { data: trackingLinks }] =
    await Promise.all([
      admin
        .from("campaigns")
        .select("*, campaign_budgets(funded_pool_minor, remaining_pool_minor, accrued_minor)")
        .eq("id", id)
        .single(),
      admin
        .from("content_submissions")
        .select(
          "id, platform, post_url, title, status, draft_status, current_views, reported_views, proof_screenshot_url, draft_video_url, verification_method, accrued_minor, rejection_reason, profiles(username), social_accounts(handle)"
        )
        .eq("campaign_id", id)
        .order("created_at", { ascending: false }),
      admin
        .from("submission_appeals")
        .select("id, submission_id, reason, status, created_at, profiles!submission_appeals_user_id_fkey(username), content_submissions!inner(campaign_id, post_url)")
        .eq("content_submissions.campaign_id", id)
        .eq("status", "open")
        .order("created_at", { ascending: false }),
      admin
        .from("payment_orders")
        .select("id")
        .eq("campaign_id", id)
        .eq("status", "paid")
        .limit(1),
      admin
        .from("tracking_links")
        .select("clicks_count")
        .eq("campaign_id", id),
    ]);

  if (!campaign) notFound();

  const [{ data: membership }, { data: orgWallet }] = await Promise.all([
    admin
      .from("org_members")
      .select("member_role")
      .eq("org_id", campaign.org_id)
      .eq("user_id", session.user.id)
      .maybeSingle(),
    admin
      .from("wallet_accounts")
      .select("balance_minor")
      .eq("owner_type", "organization")
      .eq("owner_id", campaign.org_id)
      .eq("bucket", "available")
      .eq("currency", "INR")
      .maybeSingle(),
  ]);

  if (!membership && session.user.role !== "admin") {
    return (
      <AppShell session={session}>
        <Card className="p-8 text-center">
          <p className="text-sm font-semibold">Brand Workspace Access Required</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            You are not a member of the organization that owns this campaign.
          </p>
          <Link href="/brand" className="mt-4 inline-block">
            <Button variant="outline">Back to Brand Studio</Button>
          </Link>
        </Card>
      </AppShell>
    );
  }

  const budget = Array.isArray(campaign.campaign_budgets)
    ? campaign.campaign_budgets[0]
    : campaign.campaign_budgets;

  const subIds = (submissions ?? []).map((s) => s.id);
  const totalViewsSum = (submissions ?? []).reduce(
    (sum, s) => sum + Number(s.current_views ?? 0),
    0
  );
  const totalClicks = (trackingLinks ?? []).reduce(
    (sum, t) => sum + Number(t.clicks_count ?? 0),
    0
  );

  let chartSeries = buildSevenDaySeries([], totalViewsSum);
  if (subIds.length > 0) {
    const sevenDaysAgo = getDaysAgoIso(7);
    const { data: snaps } = await admin
      .from("view_snapshots")
      .select("captured_at, views, accrued_delta_minor")
      .in("submission_id", subIds)
      .gte("captured_at", sevenDaysAgo)
      .order("captured_at", { ascending: true });
    chartSeries = buildSevenDaySeries(snaps ?? [], totalViewsSum);
  }

  return (
    <AppShell session={session}>
      <BrandModerationClient
        campaign={{
          id: campaign.id,
          slug: campaign.slug,
          title: campaign.title,
          status: campaign.status,
          visibility: (campaign.visibility as "public" | "invite_only") ?? "public",
          inviteCode: campaign.invite_code ?? null,
          fundedPoolMinor: Number(budget?.funded_pool_minor ?? 0),
          remainingPoolMinor: Number(budget?.remaining_pool_minor ?? 0),
          accruedMinor: Number(budget?.accrued_minor ?? 0),
        }}
        hasPaidInvoice={(paidOrders ?? []).length > 0}
        orgCreditMinor={Number(orgWallet?.balance_minor ?? 0)}
        razorpayReady={session.envStatus.razorpayTest}
        attributionClicks={totalClicks}
        chartSeries={chartSeries}
        submissions={(submissions ?? []).map((s) => {
          const prof = Array.isArray(s.profiles) ? s.profiles[0] : s.profiles;
          const soc = Array.isArray(s.social_accounts) ? s.social_accounts[0] : s.social_accounts;
          return {
            id: s.id,
            platform: s.platform,
            postUrl: s.post_url,
            title: s.title ?? "Clip submission",
            status: s.status,
            draftStatus: s.draft_status ?? "not_required",
            currentViews: Number(s.current_views ?? 0),
            reportedViews: Number(s.reported_views ?? 0),
            proofScreenshotUrl: s.proof_screenshot_url ?? null,
            draftVideoUrl: s.draft_video_url ?? null,
            verificationMethod: s.verification_method ?? "pending",
            accruedMinor: Number(s.accrued_minor ?? 0),
            rejectionReason: s.rejection_reason,
            creatorUsername: prof?.username ?? "creator",
            socialHandle: soc?.handle ?? "@page",
          };
        })}
        openAppeals={(appeals ?? []).map((a) => {
          const prof = Array.isArray(a.profiles) ? a.profiles[0] : a.profiles;
          const sub = Array.isArray(a.content_submissions)
            ? a.content_submissions[0]
            : a.content_submissions;
          return {
            id: a.id,
            submissionId: a.submission_id,
            reason: a.reason,
            creatorUsername: prof?.username ?? "creator",
            postUrl: sub?.post_url ?? "",
          };
        })}
      />
    </AppShell>
  );
}

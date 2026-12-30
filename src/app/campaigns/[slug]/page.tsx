import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { CampaignDetailClient } from "@/components/campaign-detail-client";
import { getCampaignBySlugForViewer, getViewerSession } from "@/lib/data-service";
import { formatMoney, maskUsername } from "@/lib/format";
import { createAdminSupabase, createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ invite?: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { invite } = await searchParams;
  const session = await getViewerSession();
  const campaign = await getCampaignBySlugForViewer({
    slug,
    userId: session.user?.id,
    role: session.user?.role,
    inviteCode: invite ?? null,
  });
  if (!campaign) {
    return { title: "Campaign Not Found — Velo" };
  }
  const rate =
    campaign.rewardModel === "fixed"
      ? `${formatMoney(campaign.fixedRewardMinor, campaign.currency)} / post`
      : `${formatMoney(campaign.cpmMinor, campaign.currency)} / 1k views`;
  return {
    title: `${campaign.title} (${rate}) — Velo`,
    description: campaign.description.slice(0, 155),
  };
}

export default async function CampaignDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ invite?: string }>;
}) {
  const { slug } = await params;
  const { invite } = await searchParams;
  const session = await getViewerSession();

  const campaign = await getCampaignBySlugForViewer({
    slug,
    userId: session.user?.id,
    role: session.user?.role,
    inviteCode: invite ?? null,
  });
  if (!campaign) {
    notFound();
  }

  let hasJoined = false;
  let isBookmarked = false;
  let initialTrackingLink: { code: string; clicks_count: number } | null = null;
  let connectedAccounts: { id: string; platform: string; handle: string; followers_count: number; status: string }[] = [];
  let mySubmissions: {
    id: string;
    platform: string;
    post_url: string;
    status: string;
    draft_status: string;
    current_views: number;
    reported_views: number;
    proof_screenshot_url: string | null;
    accrued_minor: number;
    rejection_reason: string | null;
  }[] = [];
  let leaderboard: { username: string; views: number; earnedMinor: number; posts: number }[] = [];

  if (session.mode === "live") {
    const admin = createAdminSupabase();
    const supabase = await createServerSupabase();
    const db = admin ?? supabase;

    if (db) {
      const { data: subs } = await db
        .from("content_submissions")
        .select("user_id, current_views, accrued_minor, status, profiles(username, is_private_profile)")
        .eq("campaign_id", campaign.id)
        .in("status", ["approved", "tracking", "completed"]);

      const agg = new Map<string, { username: string; views: number; earnedMinor: number; posts: number }>();
      for (const s of subs ?? []) {
        const prof = Array.isArray(s.profiles) ? s.profiles[0] : s.profiles;
        const rawUser = prof?.username ?? "creator";
        const display = maskUsername(rawUser, Boolean(prof?.is_private_profile));
        const cur = agg.get(s.user_id) ?? { username: display, views: 0, earnedMinor: 0, posts: 0 };
        cur.views += Number(s.current_views ?? 0);
        cur.earnedMinor += Number(s.accrued_minor ?? 0);
        cur.posts += 1;
        agg.set(s.user_id, cur);
      }
      leaderboard = Array.from(agg.values()).sort((a, b) => b.views - a.views);
    }

    if (session.user && supabase) {
      const [{ data: part }, { data: socials }, { data: subs }, { data: bm }, { data: tLink }] = await Promise.all([
        supabase
          .from("campaign_participations")
          .select("id, status")
          .eq("campaign_id", campaign.id)
          .eq("user_id", session.user.id)
          .maybeSingle(),
        supabase
          .from("social_accounts")
          .select("id, platform, handle, followers_count, status")
          .eq("user_id", session.user.id)
          .eq("status", "verified"),
        supabase
          .from("content_submissions")
          .select("id, platform, post_url, status, draft_status, current_views, reported_views, proof_screenshot_url, accrued_minor, rejection_reason")
          .eq("campaign_id", campaign.id)
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("campaign_bookmarks")
          .select("id")
          .eq("campaign_id", campaign.id)
          .eq("user_id", session.user.id)
          .maybeSingle(),
        supabase
          .from("tracking_links")
          .select("code, clicks_count")
          .eq("campaign_id", campaign.id)
          .eq("user_id", session.user.id)
          .maybeSingle(),
      ]);

      hasJoined = part?.status === "approved";
      isBookmarked = Boolean(bm);
      initialTrackingLink = tLink ? { code: tLink.code, clicks_count: Number(tLink.clicks_count ?? 0) } : null;
      connectedAccounts = socials ?? [];
      mySubmissions = (subs ?? []).map((s) => ({
        ...s,
        current_views: Number(s.current_views ?? 0),
        reported_views: Number(s.reported_views ?? 0),
        proof_screenshot_url: s.proof_screenshot_url ?? null,
        accrued_minor: Number(s.accrued_minor ?? 0),
      }));
    }
  }

  return (
    <AppShell session={session}>
      <CampaignDetailClient
        campaign={campaign}
        viewerRole={session.user?.role ?? null}
        inviteCode={invite ?? null}
        isLoggedIn={Boolean(session.user)}
        isPreviewMode={session.mode === "preview"}
        hasJoined={hasJoined}
        initialBookmarked={isBookmarked}
        initialTrackingLink={initialTrackingLink}
        connectedAccounts={connectedAccounts}
        mySubmissions={mySubmissions}
        leaderboard={leaderboard}
      />
    </AppShell>
  );
}

import { NextResponse } from "next/server";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { fetchYouTubeVideoStats } from "@/lib/youtube";

async function handleSync(req: Request, bodyOverride?: { submissionId?: string }) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const authHeader = req.headers.get("authorization");
  const cronValid = Boolean(
    process.env.CRON_SECRET && authHeader === `Bearer ${process.env.CRON_SECRET}`
  );

  let callerUserId: string | null = null;
  let callerIsAdmin = false;

  if (!cronValid) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    callerUserId = user.id;
    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    callerIsAdmin = profile?.role === "admin";
  }

  const body = (bodyOverride ?? (await req.json().catch(() => ({})))) as Record<string, unknown>;
  const submissionIdFilter = typeof body?.submissionId === "string" ? body.submissionId : null;

  if (body && "simulateViews" in body && body.simulateViews !== undefined) {
    return NextResponse.json(
      { error: "Synthetic view simulation is disabled. Use live YouTube Data API sync or Brand Insights Proof verification." },
      { status: 403 }
    );
  }

  // Always auto-release matured T+7 pending balances & execute due 7-day account deletions on global sync/cron
  let holdReleaseResult: Record<string, unknown> | null = null;
  let deletionResult: Record<string, unknown> | null = null;
  if (!submissionIdFilter && (cronValid || callerIsAdmin || callerUserId)) {
    const { data: releaseData } = await admin.rpc("release_matured_pending_balances", {
      p_hold_days: 7,
    });
    holdReleaseResult = (releaseData as Record<string, unknown> | null) ?? null;

    if (cronValid || callerIsAdmin) {
      const { data: delData } = await admin.rpc("execute_due_account_deletions", {
        p_grace_days: 7,
      });
      deletionResult = (delData as Record<string, unknown> | null) ?? null;
    }
  }

  let query = admin
    .from("content_submissions")
    .select("id, user_id, campaign_id, platform, canonical_post_id, current_views, reported_views, likes_count, comments_count, shares_count, campaigns(org_id)")
    .in("status", ["approved", "tracking"]);

  if (submissionIdFilter) {
    query = query.eq("id", submissionIdFilter);
  } else if (!cronValid && !callerIsAdmin && callerUserId) {
    query = query.eq("user_id", callerUserId);
  }

  const { data: subs } = await query.limit(100);
  if (!subs || subs.length === 0) {
    return NextResponse.json({
      ok: true,
      synced: 0,
      holdRelease: holdReleaseResult,
      deletions: deletionResult,
      message: "No approved/tracking submissions to sync.",
    });
  }

  if (submissionIdFilter && !cronValid && !callerIsAdmin && callerUserId) {
    const target = subs[0];
    const campRel = Array.isArray(target.campaigns) ? target.campaigns[0] : target.campaigns;
    let allowed = target.user_id === callerUserId;
    if (!allowed && campRel?.org_id) {
      const { data: orgMem } = await admin
        .from("org_members")
        .select("id")
        .eq("org_id", campRel.org_id)
        .eq("user_id", callerUserId)
        .maybeSingle();
      allowed = Boolean(orgMem);
    }
    if (!allowed) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const ytIds = subs
    .filter((s) => s.platform === "youtube" && s.canonical_post_id.startsWith("yt:"))
    .map((s) => s.canonical_post_id.replace("yt:", ""));

  const ytMap = await fetchYouTubeVideoStats(ytIds);

  const results = [];
  const bucketKey = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  for (const sub of subs) {
    let nextViews = Number(sub.current_views ?? 0);
    let nextLikes = Number(sub.likes_count ?? 0);
    let nextComments = Number(sub.comments_count ?? 0);
    const nextShares = Number(sub.shares_count ?? 0);

    const ytId = sub.canonical_post_id.replace("yt:", "");
    const liveYt = ytMap.get(ytId);

    if (liveYt) {
      nextViews = liveYt.views;
      nextLikes = liveYt.likes;
      nextComments = liveYt.comments;
    } else {
      results.push({
        submissionId: sub.id,
        views: nextViews,
        result: {
          status: sub.platform === "youtube" ? "youtube_stats_unavailable" : "awaiting_manual_proof_verification",
          platform: sub.platform,
          reportedViews: Number(sub.reported_views ?? 0),
        },
      });
      continue;
    }

    const { data: rpcRes } = await admin.rpc("record_view_snapshot_and_accrue", {
      p_submission_id: sub.id,
      p_idempotency_key: `sync_${sub.id}_${bucketKey}`,
      p_views: nextViews,
      p_likes: nextLikes,
      p_comments: nextComments,
      p_shares: nextShares,
    });

    await admin
      .from("content_submissions")
      .update({
        verification_method: "youtube_api",
        updated_at: new Date().toISOString(),
      })
      .eq("id", sub.id);

    results.push({ submissionId: sub.id, views: nextViews, result: rpcRes });
  }

  return NextResponse.json({
    ok: true,
    synced: results.length,
    holdRelease: holdReleaseResult,
    deletions: deletionResult,
    results,
  });
}

export async function GET(req: Request) {
  return handleSync(req, {});
}

export async function POST(req: Request) {
  return handleSync(req);
}

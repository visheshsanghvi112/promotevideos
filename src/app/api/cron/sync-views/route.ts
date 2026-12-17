import { NextResponse } from "next/server";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

async function fetchYouTubeStats(videoIds: string[]): Promise<Map<string, { views: number; likes: number; comments: number }>> {
  const map = new Map<string, { views: number; likes: number; comments: number }>();
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey || videoIds.length === 0) return map;

  // Batch up to 50 IDs per 1-quota-unit call
  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50);
    const url = `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${batch.join(",")}&key=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) continue;
    const json = await res.json();
    for (const item of json.items ?? []) {
      map.set(item.id, {
        views: Number(item.statistics?.viewCount ?? 0),
        likes: Number(item.statistics?.likeCount ?? 0),
        comments: Number(item.statistics?.commentCount ?? 0),
      });
    }
  }
  return map;
}

async function handleSync(req: Request, bodyOverride?: { submissionId?: string; simulateViews?: number }) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  // Allow either Cron Secret header OR authenticated user (scoped by role)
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

  const body = bodyOverride ?? (await req.json().catch(() => ({})));
  const submissionIdFilter = typeof body?.submissionId === "string" ? body.submissionId : null;
  const simulateIncrement = typeof body?.simulateViews === "number" ? body.simulateViews : null;

  // Never allow creators or unprivileged accounts to inject synthetic simulateViews
  if (simulateIncrement !== null) {
    const allowSim = process.env.NODE_ENV !== "production" || process.env.ALLOW_TEST_SIMULATION === "true";
    if (!allowSim || (!cronValid && !callerIsAdmin)) {
      return NextResponse.json(
        { error: "Synthetic view simulation is restricted to authorized non-production admin tests." },
        { status: 403 }
      );
    }
  }

  let query = admin
    .from("content_submissions")
    .select("id, user_id, campaign_id, platform, canonical_post_id, current_views, reported_views, likes_count, comments_count, shares_count, campaigns(org_id)")
    .in("status", ["approved", "tracking"]);

  if (submissionIdFilter) {
    query = query.eq("id", submissionIdFilter);
  } else if (!cronValid && !callerIsAdmin && callerUserId) {
    // Non-admin manual sync only refreshes the caller's own submissions
    query = query.eq("user_id", callerUserId);
  }

  const { data: subs } = await query.limit(100);
  if (!subs || subs.length === 0) {
    return NextResponse.json({ ok: true, synced: 0, message: "No approved/tracking submissions to sync." });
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

  const ytMap = await fetchYouTubeStats(ytIds);

  const results = [];
  const bucketKey = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  for (const sub of subs) {
    let nextViews = Number(sub.current_views ?? 0);
    let nextLikes = Number(sub.likes_count ?? 0);
    let nextComments = Number(sub.comments_count ?? 0);
    const nextShares = Number(sub.shares_count ?? 0);

    const ytId = sub.canonical_post_id.replace("yt:", "");
    const liveYt = ytMap.get(ytId);

    if (liveYt && simulateIncrement === null) {
      nextViews = liveYt.views;
      nextLikes = liveYt.likes;
      nextComments = liveYt.comments;
    } else if (simulateIncrement !== null) {
      // Explicit prototype simulation triggered by moderator test control
      nextViews += simulateIncrement;
      nextLikes += Math.round(simulateIncrement * 0.045);
      nextComments += Math.round(simulateIncrement * 0.004);
    } else {
      // Non-YouTube platforms wait for Creator Insights Proof + Brand/Admin verification (no GST/Meta app block)
      results.push({
        submissionId: sub.id,
        views: nextViews,
        result: {
          status: "awaiting_manual_proof_verification",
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
        verification_method: liveYt ? "youtube_api" : "simulated_test",
        updated_at: new Date().toISOString(),
      })
      .eq("id", sub.id);

    results.push({ submissionId: sub.id, views: nextViews, result: rpcRes });
  }

  return NextResponse.json({ ok: true, synced: results.length, results });
}

export async function GET(req: Request) {
  return handleSync(req, {});
}

export async function POST(req: Request) {
  return handleSync(req);
}

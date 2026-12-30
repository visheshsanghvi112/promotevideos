import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/rbac";
import { canonicalizePostUrl } from "@/lib/format";
import { maybeRecordReferralReward } from "@/lib/notify";
import { fetchYouTubeVideoStats } from "@/lib/youtube";

const PublishSchema = z.object({
  postUrl: z.string().url(),
  proofScreenshotUrl: z.string().url().optional(),
  reportedViews: z.number().int().min(0).max(500_000_000).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: submissionId } = await context.params;
  const auth = await requireRole(["creator", "admin"], "Only Creator accounts can publish approved drafts.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;

  const body = await req.json().catch(() => null);
  const parsed = PublishSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid published social post URL." }, { status: 400 });
  }

  const { data: sub } = await admin
    .from("content_submissions")
    .select("*, campaigns(id, org_id, title, status, reward_model)")
    .eq("id", submissionId)
    .single();

  if (!sub || sub.user_id !== user.id) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }
  if (sub.status !== "draft" || sub.draft_status !== "draft_approved") {
    return NextResponse.json(
      { error: "Draft must be approved by the brand before attaching a live post URL." },
      { status: 400 }
    );
  }

  const canonical = canonicalizePostUrl(sub.platform, parsed.data.postUrl);
  if (!canonical.valid) {
    return NextResponse.json({ error: canonical.error }, { status: 400 });
  }

  const campRel = Array.isArray(sub.campaigns) ? sub.campaigns[0] : sub.campaigns;

  const { data: updated, error } = await admin
    .from("content_submissions")
    .update({
      post_url: canonical.normalizedUrl,
      canonical_post_id: canonical.canonicalId,
      status: "approved",
      proof_screenshot_url: parsed.data.proofScreenshotUrl ?? sub.proof_screenshot_url,
      reported_views: parsed.data.reportedViews ?? sub.reported_views ?? 0,
      proof_updated_at: parsed.data.proofScreenshotUrl ? new Date().toISOString() : sub.proof_updated_at,
      verification_method:
        sub.platform === "youtube"
          ? "youtube_api"
          : parsed.data.proofScreenshotUrl
          ? "manual_proof"
          : "pending",
      updated_at: new Date().toISOString(),
    })
    .eq("id", submissionId)
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "This exact live URL has already been submitted to this campaign." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Trigger immediate initial sync / Fixed payout accrual since draft was already approved
  let views = 0;
  let likes = 0;
  let comments = 0;
  if (sub.platform === "youtube" && canonical.canonicalId.startsWith("yt:")) {
    const ytMap = await fetchYouTubeVideoStats([canonical.canonicalId.slice(3)]);
    const live = ytMap.get(canonical.canonicalId.slice(3));
    if (live) {
      views = live.views;
      likes = live.likes;
      comments = live.comments;
    }
  }

  if (campRel?.status === "active" && (campRel.reward_model !== "cpm" || views > 0)) {
    const { data: accRes } = await admin.rpc("record_view_snapshot_and_accrue", {
      p_submission_id: submissionId,
      p_idempotency_key: `publish_${submissionId}_${Date.now()}`,
      p_views: views,
      p_likes: likes,
      p_comments: comments,
      p_shares: 0,
    });
    if (Number((accRes as { delta_minor?: number } | null)?.delta_minor ?? 0) > 0) {
      await maybeRecordReferralReward(admin, sub.user_id, submissionId);
    }
  }
  await admin.rpc("award_creator_xp", {
    p_user_id: sub.user_id,
    p_xp_delta: 75,
    p_reputation_delta: 1,
  });

  if (campRel?.org_id) {
    const { data: members } = await admin
      .from("org_members")
      .select("user_id")
      .eq("org_id", campRel.org_id)
      .limit(10);
    if (members && members.length > 0) {
      await admin.from("notifications").insert(
        members.map((m) => ({
          user_id: m.user_id,
          title: "Approved draft published live",
          body: `Creator attached live ${sub.platform} URL on ${campRel.title ?? "campaign"}.`,
          href: `/brand/campaigns/${sub.campaign_id}`,
        }))
      );
    }
  }

  return NextResponse.json({ ok: true, submission: updated });
}

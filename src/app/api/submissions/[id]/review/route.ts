import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { maybeRecordReferralReward, notifyUser } from "@/lib/notify";
import { fetchYouTubeVideoStats } from "@/lib/youtube";

const ReviewSchema = z.object({
  decision: z.enum(["approved", "denied"]),
  rejectionReason: z.string().max(500).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: submissionId } = await context.params;
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = ReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review decision" }, { status: 400 });
  }
  if (parsed.data.decision === "denied" && !parsed.data.rejectionReason?.trim()) {
    return NextResponse.json(
      { error: "A rejection reason is required when denying a submission." },
      { status: 400 }
    );
  }

  const { data: submission } = await admin
    .from("content_submissions")
    .select("*, campaigns(org_id, title, status, reward_model)")
    .eq("id", submissionId)
    .single();

  if (!submission) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }

  const campRel = Array.isArray(submission.campaigns) ? submission.campaigns[0] : submission.campaigns;

  const [{ data: profile }, { data: orgMember }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).single(),
    admin
      .from("org_members")
      .select("member_role")
      .eq("org_id", campRel?.org_id)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (profile?.role !== "admin" && !orgMember) {
    return NextResponse.json({ error: "Only campaign brand reviewers or admins can moderate." }, { status: 403 });
  }

  const isDraftReview = submission.status === "draft" && submission.draft_status === "pending_draft";

  if (isDraftReview) {
    const nextStatus = parsed.data.decision === "approved" ? "draft" : "denied";
    const nextDraftStatus = parsed.data.decision === "approved" ? "draft_approved" : "draft_denied";
    const { error } = await admin
      .from("content_submissions")
      .update({
        status: nextStatus,
        draft_status: nextDraftStatus,
        rejection_reason:
          parsed.data.decision === "denied" ? parsed.data.rejectionReason?.trim() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", submissionId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await admin.from("notifications").insert({
      user_id: submission.user_id,
      title:
        parsed.data.decision === "approved"
          ? "Pre-publish draft approved!"
          : "Pre-publish draft requires edits",
      body:
        parsed.data.decision === "approved"
          ? `Your draft for ${campRel?.title ?? "campaign"} is approved. Publish your post and attach the live URL to start earning.`
          : `Your draft was denied: ${parsed.data.rejectionReason}`,
      href: "/my-campaigns",
    });

    await admin.from("audit_logs").insert({
      actor_id: user.id,
      action: `submission.draft_${parsed.data.decision}`,
      entity_type: "content_submission",
      entity_id: submissionId,
      metadata: { rejectionReason: parsed.data.rejectionReason ?? null },
    });

    return NextResponse.json({ ok: true, status: nextStatus, draftStatus: nextDraftStatus });
  }

  const { error } = await admin
    .from("content_submissions")
    .update({
      status: parsed.data.decision,
      rejection_reason:
        parsed.data.decision === "denied" ? parsed.data.rejectionReason?.trim() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", submissionId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Trigger immediate fixed/hybrid reward accrual or YouTube initial sync when approved
  if (parsed.data.decision === "approved" && campRel?.status === "active") {
    let views = Number(submission.current_views ?? 0);
    let likes = Number(submission.likes_count ?? 0);
    let comments = Number(submission.comments_count ?? 0);
    if (submission.platform === "youtube" && submission.canonical_post_id?.startsWith("yt:")) {
      const ytMap = await fetchYouTubeVideoStats([submission.canonical_post_id.slice(3)]);
      const live = ytMap.get(submission.canonical_post_id.slice(3));
      if (live) {
        views = live.views;
        likes = live.likes;
        comments = live.comments;
      }
    }
    if (campRel.reward_model !== "cpm" || views > 0) {
      const { data: accRes } = await admin.rpc("record_view_snapshot_and_accrue", {
        p_submission_id: submissionId,
        p_idempotency_key: `approve_${submissionId}_${Date.now()}`,
        p_views: views,
        p_likes: likes,
        p_comments: comments,
        p_shares: Number(submission.shares_count ?? 0),
      });
      if (Number((accRes as { delta_minor?: number } | null)?.delta_minor ?? 0) > 0) {
        await maybeRecordReferralReward(admin, submission.user_id, submissionId);
      }
    }
    await admin.rpc("award_creator_xp", {
      p_user_id: submission.user_id,
      p_xp_delta: 100,
      p_reputation_delta: 1,
    });
  } else if (parsed.data.decision === "denied") {
    await admin.rpc("award_creator_xp", {
      p_user_id: submission.user_id,
      p_xp_delta: 0,
      p_reputation_delta: -2,
    });
  }

  await notifyUser({
    admin,
    userId: submission.user_id,
    title:
      parsed.data.decision === "approved"
        ? "Submission approved"
        : "Submission requires changes",
    body:
      parsed.data.decision === "approved"
        ? `Your clip for ${campRel?.title ?? "campaign"} is approved and now tracking views.`
        : `Your clip was denied: ${parsed.data.rejectionReason}`,
    href: "/my-campaigns",
  });

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    action: `submission.${parsed.data.decision}`,
    entity_type: "content_submission",
    entity_id: submissionId,
    metadata: { rejectionReason: parsed.data.rejectionReason ?? null },
  });

  return NextResponse.json({ ok: true, status: parsed.data.decision });
}

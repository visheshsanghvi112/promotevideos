import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { maybeRecordReferralReward, notifyUser } from "@/lib/notify";

const VerifyViewsSchema = z.object({
  verifiedViews: z.number().int().min(0).max(500_000_000),
  verifiedLikes: z.number().int().min(0).max(100_000_000).optional(),
  verifiedComments: z.number().int().min(0).max(50_000_000).optional(),
  approveIfPending: z.boolean().optional(),
  note: z.string().max(400).optional(),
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
  const parsed = VerifyViewsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid non-negative verified view count." }, { status: 400 });
  }

  const { data: submission } = await admin
    .from("content_submissions")
    .select("*, campaigns(org_id, title)")
    .eq("id", submissionId)
    .single();

  if (!submission) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }

  if (submission.status === "denied" || submission.status === "clawed_back") {
    return NextResponse.json(
      { error: "Cannot verify views on a denied or clawed-back submission." },
      { status: 400 }
    );
  }

  const campaignRel = Array.isArray(submission.campaigns)
    ? submission.campaigns[0]
    : submission.campaigns;

  const [{ data: profile }, { data: orgMember }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).single(),
    admin
      .from("org_members")
      .select("member_role")
      .eq("org_id", campaignRel?.org_id)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (profile?.role !== "admin" && !orgMember) {
    return NextResponse.json(
      { error: "Only campaign brand reviewers or admins can verify views." },
      { status: 403 }
    );
  }

  if (submission.status === "pending_review") {
    if (parsed.data.approveIfPending === false) {
      return NextResponse.json(
        { error: "Approve the submission before accruing verified views." },
        { status: 400 }
      );
    }
    const { error: approveErr } = await admin
      .from("content_submissions")
      .update({
        status: "approved",
        rejection_reason: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", submissionId);

    if (approveErr) {
      return NextResponse.json({ error: approveErr.message }, { status: 500 });
    }
  }

  const nextLikes =
    parsed.data.verifiedLikes ??
    Math.max(Number(submission.likes_count ?? 0), Number(submission.reported_likes ?? 0));
  const nextComments =
    parsed.data.verifiedComments ??
    Math.max(Number(submission.comments_count ?? 0), Number(submission.reported_comments ?? 0));

  const { data: rpcRes, error: rpcErr } = await admin.rpc("record_view_snapshot_and_accrue", {
    p_submission_id: submissionId,
    p_idempotency_key: `verify_${submissionId}_${Date.now()}`,
    p_views: parsed.data.verifiedViews,
    p_likes: nextLikes,
    p_comments: nextComments,
    p_shares: Number(submission.shares_count ?? 0),
  });

  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 500 });
  }

  await admin
    .from("content_submissions")
    .update({
      verification_method: submission.platform === "youtube" ? "youtube_api" : "manual_proof",
      last_verified_by: user.id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", submissionId);

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    action: "submission.verify_views",
    entity_type: "content_submission",
    entity_id: submissionId,
    metadata: {
      platform: submission.platform,
      verifiedViews: parsed.data.verifiedViews,
      reportedViews: Number(submission.reported_views ?? 0),
      note: parsed.data.note ?? null,
      ledgerResult: rpcRes ?? {},
    },
  });

  if (Number((rpcRes as { delta_minor?: number } | null)?.delta_minor ?? 0) > 0) {
    await Promise.all([
      admin.rpc("award_creator_xp", {
        p_user_id: submission.user_id,
        p_xp_delta: 50,
        p_reputation_delta: 0.5,
      }),
      maybeRecordReferralReward(admin, submission.user_id, submissionId),
    ]);
  }

  await notifyUser({
    admin,
    userId: submission.user_id,
    title: "Views verified & ledger updated",
    body: `${parsed.data.verifiedViews.toLocaleString("en-US")} verified views recorded on ${campaignRel?.title ?? "your campaign"}.`,
    href: "/my-campaigns",
  });

  return NextResponse.json({
    ok: true,
    verifiedViews: parsed.data.verifiedViews,
    result: rpcRes,
  });
}

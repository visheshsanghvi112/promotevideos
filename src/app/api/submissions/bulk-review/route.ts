import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { maybeRecordReferralReward } from "@/lib/notify";

const BulkReviewSchema = z.object({
  campaignId: z.string().uuid(),
  submissionIds: z.array(z.string().uuid()).min(1).max(100),
  decision: z.enum(["approved", "denied"]),
  rejectionReason: z.string().max(500).optional(),
});

export async function POST(req: Request) {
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
  const parsed = BulkReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid bulk review payload" }, { status: 400 });
  }

  const input = parsed.data;
  if (input.decision === "denied" && !input.rejectionReason?.trim()) {
    return NextResponse.json(
      { error: "Provide a rejection reason when bulk-denying submissions." },
      { status: 400 }
    );
  }

  const { data: campaign } = await admin
    .from("campaigns")
    .select("id, org_id, title, status, reward_model")
    .eq("id", input.campaignId)
    .single();

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const [{ data: profile }, { data: orgMember }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).single(),
    admin
      .from("org_members")
      .select("member_role")
      .eq("org_id", campaign.org_id)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (profile?.role !== "admin" && !orgMember) {
    return NextResponse.json(
      { error: "Only campaign brand reviewers or admins can bulk-moderate." },
      { status: 403 }
    );
  }

  const { data: updatedSubs, error } = await admin
    .from("content_submissions")
    .update({
      status: input.decision,
      rejection_reason:
        input.decision === "denied" ? input.rejectionReason?.trim() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("campaign_id", input.campaignId)
    .in("id", input.submissionIds)
    .neq("status", "draft")
    .select("id, user_id, current_views, likes_count, comments_count, shares_count");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (input.decision === "approved" && campaign.status === "active") {
    for (const s of updatedSubs ?? []) {
      if (campaign.reward_model !== "cpm") {
        const { data: accRes } = await admin.rpc("record_view_snapshot_and_accrue", {
          p_submission_id: s.id,
          p_idempotency_key: `bulk_approve_${s.id}_${Date.now()}`,
          p_views: Number(s.current_views ?? 0),
          p_likes: Number(s.likes_count ?? 0),
          p_comments: Number(s.comments_count ?? 0),
          p_shares: Number(s.shares_count ?? 0),
        });
        if (Number((accRes as { delta_minor?: number } | null)?.delta_minor ?? 0) > 0) {
          await maybeRecordReferralReward(admin, s.user_id, s.id);
        }
      }
      await admin.rpc("award_creator_xp", {
        p_user_id: s.user_id,
        p_xp_delta: 100,
        p_reputation_delta: 1,
      });
    }
  }

  if (updatedSubs && updatedSubs.length > 0) {
    await admin.from("notifications").insert(
      updatedSubs.map((s) => ({
        user_id: s.user_id,
        title:
          input.decision === "approved"
            ? "Submission approved"
            : "Submission requires changes",
        body:
          input.decision === "approved"
            ? `Your clip for ${campaign.title} was approved and is now tracking views.`
            : `Your clip for ${campaign.title} was denied: ${input.rejectionReason}`,
        href: "/my-campaigns",
      }))
    );

    await admin.from("audit_logs").insert({
      actor_id: user.id,
      action: `submission.bulk_${input.decision}`,
      entity_type: "campaign",
      entity_id: campaign.id,
      metadata: {
        count: updatedSubs.length,
        submissionIds: updatedSubs.map((s) => s.id),
      },
    });
  }

  return NextResponse.json({
    ok: true,
    updated: updatedSubs?.length ?? 0,
    decision: input.decision,
  });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const BrandActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("refund_and_end") }),
  z.object({
    action: z.literal("review_appeal"),
    appealId: z.string().uuid(),
    decision: z.enum(["approved_overturned", "upheld"]),
    notes: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal("invite_member"),
    usernameOrEmail: z.string().min(3).max(120),
    memberRole: z.enum(["manager", "reviewer", "finance"]).default("reviewer"),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: campaignId } = await context.params;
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
  const parsed = BrandActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid brand action payload" }, { status: 400 });
  }

  const { data: campaign } = await admin
    .from("campaigns")
    .select("id, org_id, status, title")
    .eq("id", campaignId)
    .single();

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).single(),
    admin
      .from("org_members")
      .select("member_role")
      .eq("org_id", campaign.org_id)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (profile?.role !== "admin" && !membership) {
    return NextResponse.json({ error: "Only brand workspace members or admins can perform this action." }, { status: 403 });
  }

  const input = parsed.data;

  if (input.action === "pause") {
    if (campaign.status !== "active") {
      return NextResponse.json({ error: "Only active campaigns can be paused." }, { status: 400 });
    }
    await admin.from("campaigns").update({ status: "paused", updated_at: new Date().toISOString() }).eq("id", campaignId);
    return NextResponse.json({ ok: true, status: "paused" });
  }

  if (input.action === "resume") {
    if (campaign.status !== "paused") {
      return NextResponse.json({ error: "Only paused campaigns can be resumed." }, { status: 400 });
    }
    await admin.from("campaigns").update({ status: "active", updated_at: new Date().toISOString() }).eq("id", campaignId);
    return NextResponse.json({ ok: true, status: "active" });
  }

  if (input.action === "refund_and_end") {
    const { data, error } = await admin.rpc("refund_unspent_campaign_pool", {
      p_campaign_id: campaignId,
      p_idempotency_key: `refund_${campaignId}_${Date.now()}`,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await admin.from("audit_logs").insert({
      actor_id: user.id,
      action: "campaign.refund_and_end",
      entity_type: "campaign",
      entity_id: campaignId,
      metadata: data ?? {},
    });
    return NextResponse.json({ ok: true, result: data });
  }

  if (input.action === "review_appeal") {
    const { data: appeal } = await admin
      .from("submission_appeals")
      .select("id, submission_id, user_id, status")
      .eq("id", input.appealId)
      .single();

    if (!appeal || appeal.status !== "open") {
      return NextResponse.json({ error: "Open appeal not found" }, { status: 404 });
    }

    await admin
      .from("submission_appeals")
      .update({
        status: input.decision,
        reviewer_notes: input.notes ?? null,
        reviewed_by: user.id,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", appeal.id);

    if (input.decision === "approved_overturned") {
      await admin
        .from("content_submissions")
        .update({ status: "approved", rejection_reason: null, updated_at: new Date().toISOString() })
        .eq("id", appeal.submission_id);
    }

    await admin.from("notifications").insert({
      user_id: appeal.user_id,
      title: input.decision === "approved_overturned" ? "Appeal approved!" : "Appeal reviewed",
      body:
        input.decision === "approved_overturned"
          ? `Your clip on ${campaign.title} was overturned to Approved and is now tracking.`
          : `Your appeal on ${campaign.title} was upheld as denied.${input.notes ? ` Note: ${input.notes}` : ""}`,
      href: "/my-campaigns",
    });

    return NextResponse.json({ ok: true, decision: input.decision });
  }

  // invite_member
  const cleanTarget = input.usernameOrEmail.trim().toLowerCase();
  const { data: targetProfile } = await admin
    .from("profiles")
    .select("id, username")
    .eq("username", cleanTarget)
    .maybeSingle();

  let targetUserId = targetProfile?.id ?? null;
  if (!targetUserId) {
    const { data: usersList } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const match = usersList?.users.find((u) => u.email?.toLowerCase() === cleanTarget);
    targetUserId = match?.id ?? null;
  }

  if (!targetUserId) {
    return NextResponse.json(
      { error: "No registered Velo user found with that username or email." },
      { status: 404 }
    );
  }

  await admin.from("org_members").upsert(
    { org_id: campaign.org_id, user_id: targetUserId, member_role: input.memberRole },
    { onConflict: "org_id,user_id" }
  );

  await admin.from("notifications").insert({
    user_id: targetUserId,
    title: "Invited to Brand Workspace",
    body: `You were added as ${input.memberRole} on ${campaign.title}.`,
    href: `/brand/campaigns/${campaignId}`,
  });

  return NextResponse.json({ ok: true, invitedUserId: targetUserId });
}

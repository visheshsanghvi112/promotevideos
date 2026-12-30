import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/rbac";
import { notifyUser } from "@/lib/notify";

const InviteSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("rotate_code"),
  }),
  z.object({
    action: z.literal("invite_creator"),
    usernameOrEmail: z.string().trim().min(3).max(120),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: campaignId } = await context.params;
  const auth = await requireRole(["brand", "admin"], "Only Brand accounts can manage campaign invites.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;

  const body = await req.json().catch(() => null);
  const parsed = InviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid invitation payload" }, { status: 400 });
  }

  const { data: campaign } = await admin
    .from("campaigns")
    .select("id, org_id, slug, title, visibility, invite_code")
    .eq("id", campaignId)
    .single();

  if (!campaign) return NextResponse.json({ error: "Campaign not found" }, { status: 404 });

  const { data: membership } = await admin
    .from("org_members")
    .select("member_role")
    .eq("org_id", campaign.org_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership && auth.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (parsed.data.action === "rotate_code") {
    const newCode = `INV-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const { error } = await admin
      .from("campaigns")
      .update({ invite_code: newCode, updated_at: new Date().toISOString() })
      .eq("id", campaignId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, inviteCode: newCode });
  }

  const clean = parsed.data.usernameOrEmail.toLowerCase();
  const { data: prof } = await admin
    .from("profiles")
    .select("id, username")
    .eq("username", clean)
    .maybeSingle();

  let targetUserId = prof?.id ?? null;
  if (!targetUserId && clean.includes("@")) {
    const { data: usersList } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const match = usersList?.users.find((u) => u.email?.toLowerCase() === clean);
    targetUserId = match?.id ?? null;
  }

  const { data: invite, error } = await admin
    .from("campaign_invitations")
    .insert({
      campaign_id: campaignId,
      invited_user_id: targetUserId,
      invited_email: clean.includes("@") ? clean : null,
      status: "pending",
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (targetUserId) {
    await notifyUser({
      admin,
      userId: targetUserId,
      title: `Invited to ${campaign.title}`,
      body: `You've been invited to participate in an exclusive Brand campaign on Velo.`,
      href: `/campaigns/${campaign.slug}${campaign.invite_code ? `?invite=${campaign.invite_code}` : ""}`,
    });
  }

  return NextResponse.json({ ok: true, invite });
}

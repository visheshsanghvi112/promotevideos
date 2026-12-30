import { NextResponse } from "next/server";
import { requireRole } from "@/lib/rbac";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: campaignId } = await context.params;
  const auth = await requireRole(["creator", "admin"], "Only Creator accounts can join campaigns.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;
  const body = (await req.json().catch(() => ({}))) as { inviteCode?: string };
  const providedCode = typeof body?.inviteCode === "string" ? body.inviteCode.trim().toUpperCase() : "";

  const [{ data: campaign }, { data: budget }, { data: socials }] = await Promise.all([
    admin.from("campaigns").select("*").eq("id", campaignId).single(),
    admin.from("campaign_budgets").select("remaining_pool_minor").eq("campaign_id", campaignId).maybeSingle(),
    admin
      .from("social_accounts")
      .select("id, platform, followers_count, status")
      .eq("user_id", user.id)
      .eq("status", "verified"),
  ]);

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }
  if (campaign.status !== "active") {
    return NextResponse.json({ error: "Campaign is not accepting new participants." }, { status: 400 });
  }
  if (campaign.end_at && new Date(campaign.end_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "This campaign has ended." }, { status: 400 });
  }
  if (Number(budget?.remaining_pool_minor ?? 0) <= 0) {
    return NextResponse.json({ error: "Campaign escrow pool is exhausted." }, { status: 400 });
  }

  if (campaign.visibility === "invite_only" && auth.role !== "admin") {
    const codeMatches = Boolean(providedCode && campaign.invite_code && campaign.invite_code === providedCode);
    const { data: inv } = await admin
      .from("campaign_invitations")
      .select("id")
      .eq("campaign_id", campaignId)
      .eq("invited_user_id", user.id)
      .in("status", ["pending", "accepted"])
      .maybeSingle();

    if (!codeMatches && !inv) {
      return NextResponse.json(
        { error: "This campaign is invite-only. Open the Brand's invitation link to join." },
        { status: 403 }
      );
    }
    if (inv) {
      await admin
        .from("campaign_invitations")
        .update({ status: "accepted" })
        .eq("id", inv.id);
    }
  }

  // Enforce pre-join eligibility cleanly
  const eligibleSocial = (socials ?? []).find(
    (s) =>
      campaign.platforms.includes(s.platform) &&
      Number(s.followers_count ?? 0) >= Number(campaign.min_followers ?? 0)
  );

  if ((socials ?? []).length === 0) {
    return NextResponse.json(
      { error: "Connect and verify at least one matching social page in Settings before joining." },
      { status: 400 }
    );
  }
  if (!eligibleSocial) {
    return NextResponse.json(
      {
        error: `Requires a verified ${campaign.platforms.join("/")} account with at least ${campaign.min_followers} followers.`,
      },
      { status: 400 }
    );
  }

  const { data: participation, error } = await admin
    .from("campaign_participations")
    .upsert(
      {
        campaign_id: campaignId,
        user_id: user.id,
        status: "approved",
      },
      { onConflict: "campaign_id,user_id" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, participation });
}

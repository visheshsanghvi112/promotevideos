import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/rbac";

const OrgCreditFundSchema = z.object({
  campaignId: z.string().uuid(),
  amountInr: z.number().min(1).max(10000000),
});

export async function POST(req: Request) {
  const auth = await requireRole(["brand", "admin"], "Only Brand accounts can spend Brand refund credits.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;

  const body = await req.json().catch(() => null);
  const parsed = OrgCreditFundSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter a valid positive INR credit amount." }, { status: 400 });
  }

  const { data: campaign } = await admin
    .from("campaigns")
    .select("id, org_id, status")
    .eq("id", parsed.data.campaignId)
    .single();

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }

  const { data: membership } = await admin
    .from("org_members")
    .select("member_role")
    .eq("org_id", campaign.org_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership && auth.role !== "admin") {
    return NextResponse.json({ error: "Forbidden: not a member of this brand workspace." }, { status: 403 });
  }

  const amountMinor = Math.round(parsed.data.amountInr * 100);
  const { data, error } = await admin.rpc("fund_campaign_from_org_credit", {
    p_campaign_id: campaign.id,
    p_org_id: campaign.org_id,
    p_amount_minor: amountMinor,
    p_idempotency_key: `org_credit_${campaign.id}_${Date.now()}`,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    action: "campaign.fund_from_org_credit",
    entity_type: "campaign",
    entity_id: campaign.id,
    metadata: data ?? {},
  });

  return NextResponse.json({ ok: true, result: data });
}

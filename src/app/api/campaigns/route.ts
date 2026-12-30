import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { listPublicCampaigns } from "@/lib/data-service";
import { checkRateLimit } from "@/lib/rate-limit";
import { requireRole } from "@/lib/rbac";

const CreateCampaignSchema = z.object({
  title: z.string().min(4).max(120),
  description: z.string().min(10).max(2000),
  coverUrl: z.string().url().optional().nullable(),
  assetLinks: z
    .array(z.object({ name: z.string().min(1), url: z.string().url() }))
    .default([]),
  rewardModel: z.enum(["cpm", "fixed", "hybrid"]).default("cpm"),
  visibility: z.enum(["public", "invite_only"]).default("public"),
  cpmInr: z.number().min(0).max(50000).default(150),
  fixedRewardInr: z.number().min(0).max(500000).default(0),
  poolInr: z.number().min(500).max(10000000),
  minViews: z.number().int().min(0).max(1000000).default(1000),
  maxPerSubmissionInr: z.number().min(100).max(1000000).default(10000),
  maxPerCreatorInr: z.number().min(100).max(2000000).default(25000),
  minFollowers: z.number().int().min(0).default(0),
  platforms: z.array(z.enum(["youtube", "instagram", "tiktok", "linkedin"])).min(1),
  niches: z.array(z.string().min(1)).min(1),
  rulesMarkdown: z.string().min(5).max(4000),
  requiredTags: z.array(z.string()).default([]),
  requireDraftApproval: z.boolean().default(false),
  destinationUrl: z.string().url().optional().nullable(),
});

export async function GET() {
  const campaigns = await listPublicCampaigns();
  return NextResponse.json({ campaigns });
}

export async function POST(req: Request) {
  const auth = await requireRole(["brand", "admin"], "Only Brand accounts can launch campaigns.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;
  const rl = checkRateLimit({ key: `campaign_create:${user.id}`, limit: 10, windowMs: 60_000 });
  if (!rl.ok) return rl.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateCampaignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;

  // Locate or auto-provision brand organization for this user
  let { data: membership } = await admin
    .from("org_members")
    .select("org_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) {
    const { data: org, error: orgErr } = await admin
      .from("organizations")
      .insert({
        owner_id: user.id,
        name: "My Brand Workspace",
        slug: `brand-${user.id.slice(0, 8)}-${Date.now().toString().slice(-4)}`,
      })
      .select("id")
      .single();

    if (orgErr || !org) {
      return NextResponse.json({ error: orgErr?.message ?? "Failed to create org" }, { status: 500 });
    }
    await admin.from("org_members").insert({
      org_id: org.id,
      user_id: user.id,
      member_role: "owner",
    });
    membership = { org_id: org.id };
  }

  const slugBase = input.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  const slug = `${slugBase}-${Math.random().toString(36).slice(2, 7)}`;
  const inviteCode =
    input.visibility === "invite_only"
      ? `INV-${crypto.randomBytes(4).toString("hex").toUpperCase()}`
      : null;

  const { data: campaign, error: campErr } = await admin
    .from("campaigns")
    .insert({
      org_id: membership.org_id,
      slug,
      title: input.title,
      description: input.description,
      cover_url: input.coverUrl ?? null,
      asset_links: input.assetLinks,
      status: "pending_funding",
      visibility: input.visibility,
      invite_code: inviteCode,
      reward_model: input.rewardModel,
      currency: "INR",
      cpm_minor: Math.round(input.cpmInr * 100),
      fixed_reward_minor: Math.round(input.fixedRewardInr * 100),
      min_views: input.minViews,
      max_per_submission_minor: Math.round(input.maxPerSubmissionInr * 100),
      max_per_creator_minor: Math.round(input.maxPerCreatorInr * 100),
      min_followers: input.minFollowers,
      platforms: input.platforms,
      niches: input.niches,
      rules_markdown: input.rulesMarkdown,
      required_tags: input.requiredTags,
      require_draft_approval: input.requireDraftApproval,
      destination_url: input.destinationUrl ?? null,
    })
    .select("*")
    .single();

  if (campErr || !campaign) {
    return NextResponse.json({ error: campErr?.message ?? "Campaign creation failed" }, { status: 500 });
  }

  await admin.from("campaign_budgets").insert({
    campaign_id: campaign.id,
    currency: "INR",
    funded_pool_minor: 0,
    remaining_pool_minor: 0,
  });

  return NextResponse.json({
    campaign,
    requestedPoolMinor: Math.round(input.poolInr * 100),
  });
}

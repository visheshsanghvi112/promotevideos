import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { canonicalizePostUrl } from "@/lib/format";

const SubmitContentSchema = z.object({
  campaignId: z.string().uuid(),
  socialAccountId: z.string().uuid(),
  platform: z.enum(["youtube", "instagram", "tiktok", "linkedin"]),
  postUrl: z.string().url(),
  title: z.string().min(2).max(160).optional(),
  caption: z.string().max(1000).optional(),
  proofScreenshotUrl: z.string().url().optional(),
  reportedViews: z.number().int().min(0).max(500_000_000).optional(),
  draftVideoUrl: z.string().url().optional(),
  disclosureConfirmed: z.literal(true),
});

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json({ submissions: [] });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: submissions } = await supabase
    .from("content_submissions")
    .select("*, campaigns(title, slug, cpm_minor, currency), social_accounts(handle, platform)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({ submissions: submissions ?? [] });
}

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = SubmitContentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check URL, connected page selection, and disclosure confirmation." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const canonical = canonicalizePostUrl(input.platform, input.postUrl);
  if (!canonical.valid) {
    return NextResponse.json({ error: canonical.error }, { status: 400 });
  }

  const [{ data: participation }, { data: social }, { data: campaign }, { data: budget }] = await Promise.all([
    admin
      .from("campaign_participations")
      .select("id, status")
      .eq("campaign_id", input.campaignId)
      .eq("user_id", user.id)
      .maybeSingle(),
    admin
      .from("social_accounts")
      .select("id, user_id, platform, status")
      .eq("id", input.socialAccountId)
      .maybeSingle(),
    admin.from("campaigns").select("id, status, platforms, title, end_at").eq("id", input.campaignId).single(),
    admin.from("campaign_budgets").select("remaining_pool_minor").eq("campaign_id", input.campaignId).maybeSingle(),
  ]);

  if (!campaign || campaign.status !== "active") {
    return NextResponse.json({ error: "Campaign is not active." }, { status: 400 });
  }
  if (campaign.end_at && new Date(campaign.end_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "Campaign submission window has ended." }, { status: 400 });
  }
  if (Number(budget?.remaining_pool_minor ?? 0) <= 0) {
    return NextResponse.json({ error: "Campaign escrow pool is exhausted." }, { status: 400 });
  }
  if (!campaign.platforms.includes(input.platform)) {
    return NextResponse.json({ error: `Campaign does not accept ${input.platform}.` }, { status: 400 });
  }
  if (!participation || participation.status !== "approved") {
    return NextResponse.json({ error: "Join the campaign before submitting content." }, { status: 400 });
  }
  if (!social || social.user_id !== user.id || social.status !== "verified") {
    return NextResponse.json({ error: "Selected social account is not verified under your profile." }, { status: 403 });
  }
  if (social.platform !== input.platform) {
    return NextResponse.json({ error: "Selected social account platform does not match post URL." }, { status: 400 });
  }

  const hasProof = Boolean(input.proofScreenshotUrl || (input.reportedViews ?? 0) > 0);
  const verificationMethod =
    input.platform === "youtube"
      ? "youtube_api"
      : input.proofScreenshotUrl
      ? "manual_proof"
      : "pending";

  const { data: submission, error } = await admin
    .from("content_submissions")
    .insert({
      participation_id: participation.id,
      campaign_id: input.campaignId,
      user_id: user.id,
      social_account_id: input.socialAccountId,
      platform: input.platform,
      post_url: canonical.normalizedUrl,
      canonical_post_id: canonical.canonicalId,
      title: input.title ?? `${campaign.title} Clip`,
      caption: input.caption ?? "",
      proof_screenshot_url: input.proofScreenshotUrl ?? null,
      reported_views: input.reportedViews ?? 0,
      draft_video_url: input.draftVideoUrl ?? null,
      proof_updated_at: hasProof ? new Date().toISOString() : null,
      verification_method: verificationMethod,
      disclosure_confirmed: true,
      status: "pending_review",
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "This exact video URL has already been submitted to this campaign." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ submission });
}

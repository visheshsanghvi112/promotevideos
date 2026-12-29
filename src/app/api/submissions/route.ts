import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase } from "@/lib/supabase/server";
import { canonicalizePostUrl } from "@/lib/format";
import { requireRole } from "@/lib/rbac";

const SubmitContentSchema = z.object({
  campaignId: z.string().uuid(),
  socialAccountId: z.string().uuid(),
  platform: z.enum(["youtube", "instagram", "tiktok", "linkedin"]),
  submissionType: z.enum(["live", "draft"]).default("live"),
  postUrl: z.string().url().optional().or(z.literal("")),
  title: z.string().min(2).max(160).optional(),
  caption: z.string().max(1000).optional(),
  proofScreenshotUrl: z.string().url().optional(),
  reportedViews: z.number().int().min(0).max(500_000_000).optional(),
  draftVideoUrl: z.string().url().optional().or(z.literal("")),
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
  const auth = await requireRole(["creator", "admin"], "Only Creator accounts can submit clips.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;

  const body = await req.json().catch(() => null);
  const parsed = SubmitContentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Check URL, connected page selection, and disclosure confirmation." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const draftUrl = input.draftVideoUrl?.trim() || undefined;
  const livePostUrl = input.postUrl?.trim() || undefined;
  const isDraftSubmission = input.submissionType === "draft";

  if (isDraftSubmission) {
    if (!draftUrl) {
      return NextResponse.json(
        { error: "Provide your pre-publish draft link (Google Drive, Frame.io, or unlisted URL)." },
        { status: 400 }
      );
    }
  } else if (!livePostUrl) {
    return NextResponse.json(
      { error: "Provide your published social post URL." },
      { status: 400 }
    );
  }

  const canonical = isDraftSubmission
    ? { valid: true, canonicalId: `draft:${crypto.randomUUID()}`, normalizedUrl: draftUrl! }
    : canonicalizePostUrl(input.platform, livePostUrl!);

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
    admin
      .from("campaigns")
      .select("id, org_id, status, platforms, title, end_at, require_draft_approval")
      .eq("id", input.campaignId)
      .single(),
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
  if (isDraftSubmission && !campaign.require_draft_approval) {
    return NextResponse.json({ error: "This campaign accepts live posts directly." }, { status: 400 });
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

  const hasProof = !isDraftSubmission && Boolean(input.proofScreenshotUrl || (input.reportedViews ?? 0) > 0);
  const verificationMethod = isDraftSubmission
    ? "pending"
    : input.platform === "youtube"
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
      proof_screenshot_url: isDraftSubmission ? null : input.proofScreenshotUrl ?? null,
      reported_views: isDraftSubmission ? 0 : input.reportedViews ?? 0,
      draft_video_url: draftUrl ?? null,
      draft_status: isDraftSubmission ? "pending_draft" : "not_required",
      proof_updated_at: hasProof ? new Date().toISOString() : null,
      verification_method: verificationMethod,
      disclosure_confirmed: true,
      status: isDraftSubmission ? "draft" : "pending_review",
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

  if (isDraftSubmission && campaign.org_id) {
    const { data: members } = await admin
      .from("org_members")
      .select("user_id")
      .eq("org_id", campaign.org_id)
      .limit(10);
    if (members && members.length > 0) {
      await admin.from("notifications").insert(
        members.map((m) => ({
          user_id: m.user_id,
          title: "Pre-publish draft ready for review",
          body: `A creator submitted a draft clip for approval on ${campaign.title}.`,
          href: `/brand/campaigns/${campaign.id}`,
        }))
      );
    }
  }

  return NextResponse.json({ submission });
}

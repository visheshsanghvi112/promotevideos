import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const ProofUpdateSchema = z.object({
  proofScreenshotUrl: z.string().url().optional(),
  reportedViews: z.number().int().min(0).max(500_000_000),
  reportedLikes: z.number().int().min(0).max(100_000_000).optional(),
  reportedComments: z.number().int().min(0).max(50_000_000).optional(),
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
  const parsed = ProofUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid non-negative view count and optional screenshot URL." },
      { status: 400 }
    );
  }

  const { data: submission } = await admin
    .from("content_submissions")
    .select("id, user_id, platform, status, campaign_id, proof_screenshot_url, campaigns(org_id, title)")
    .eq("id", submissionId)
    .single();

  if (!submission) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }
  if (submission.user_id !== user.id) {
    return NextResponse.json({ error: "Only the clip owner can update Insights proof." }, { status: 403 });
  }
  if (submission.status === "denied" || submission.status === "clawed_back") {
    return NextResponse.json(
      { error: "Appeal or resolve this submission before submitting updated view proof." },
      { status: 400 }
    );
  }

  const nextProofUrl = parsed.data.proofScreenshotUrl ?? submission.proof_screenshot_url;
  if (!nextProofUrl) {
    return NextResponse.json(
      { error: "Upload an Instagram/Social Insights screenshot showing your Reel views." },
      { status: 400 }
    );
  }

  const { data: updated, error } = await admin
    .from("content_submissions")
    .update({
      proof_screenshot_url: nextProofUrl,
      reported_views: parsed.data.reportedViews,
      reported_likes: parsed.data.reportedLikes ?? 0,
      reported_comments: parsed.data.reportedComments ?? 0,
      verification_method: submission.platform === "youtube" ? "youtube_api" : "manual_proof",
      proof_updated_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", submissionId)
    .select("id, reported_views, proof_screenshot_url, proof_updated_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Notify brand workspace reviewers that new Insights proof is ready to verify
  const campaignRel = Array.isArray(submission.campaigns) ? submission.campaigns[0] : submission.campaigns;
  if (campaignRel?.org_id) {
    const { data: members } = await admin
      .from("org_members")
      .select("user_id")
      .eq("org_id", campaignRel.org_id)
      .limit(10);

    if (members && members.length > 0) {
      await admin.from("notifications").insert(
        members.map((m) => ({
          user_id: m.user_id,
          title: "Insights proof ready to verify",
          body: `Creator reported ${parsed.data.reportedViews.toLocaleString("en-US")} views with screenshot proof on ${campaignRel.title ?? "campaign"}.`,
          href: `/brand/campaigns/${submission.campaign_id}`,
        }))
      );
    }
  }

  return NextResponse.json({ ok: true, submission: updated });
}

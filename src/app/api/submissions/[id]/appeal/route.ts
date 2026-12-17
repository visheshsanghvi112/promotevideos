import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const AppealSchema = z.object({
  reason: z.string().min(10).max(1000),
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
  const parsed = AppealSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide a detailed appeal reason (10–1000 chars)." },
      { status: 400 }
    );
  }

  const { data: sub } = await admin
    .from("content_submissions")
    .select("id, user_id, status, campaign_id, campaigns(title, org_id, organizations(owner_id))")
    .eq("id", submissionId)
    .single();

  if (!sub || sub.user_id !== user.id) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }
  if (sub.status !== "denied") {
    return NextResponse.json({ error: "Only denied submissions can be appealed." }, { status: 400 });
  }

  const { data: existing } = await admin
    .from("submission_appeals")
    .select("id")
    .eq("submission_id", submissionId)
    .eq("status", "open")
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ error: "An open appeal already exists for this submission." }, { status: 409 });
  }

  const { data: appeal, error } = await admin
    .from("submission_appeals")
    .insert({
      submission_id: submissionId,
      user_id: user.id,
      reason: parsed.data.reason.trim(),
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const camp = Array.isArray(sub.campaigns) ? sub.campaigns[0] : sub.campaigns;
  const org = camp ? (Array.isArray(camp.organizations) ? camp.organizations[0] : camp.organizations) : null;
  if (org?.owner_id) {
    await admin.from("notifications").insert({
      user_id: org.owner_id,
      title: "Creator appealed a rejection",
      body: `Appeal submitted on ${camp?.title ?? "campaign"}: "${parsed.data.reason.slice(0, 80)}"`,
      href: `/brand/campaigns/${sub.campaign_id}`,
    });
  }

  return NextResponse.json({ ok: true, appeal });
}

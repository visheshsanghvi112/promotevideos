import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const ReviewSchema = z.object({
  decision: z.enum(["approved", "denied"]),
  rejectionReason: z.string().max(500).optional(),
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
  const parsed = ReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review decision" }, { status: 400 });
  }
  if (parsed.data.decision === "denied" && !parsed.data.rejectionReason?.trim()) {
    return NextResponse.json(
      { error: "A rejection reason is required when denying a submission." },
      { status: 400 }
    );
  }

  const { data: submission } = await admin
    .from("content_submissions")
    .select("*, campaigns(org_id, title)")
    .eq("id", submissionId)
    .single();

  if (!submission) {
    return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  }

  const [{ data: profile }, { data: orgMember }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).single(),
    admin
      .from("org_members")
      .select("member_role")
      .eq("org_id", submission.campaigns?.org_id)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (profile?.role !== "admin" && !orgMember) {
    return NextResponse.json({ error: "Only campaign brand reviewers or admins can moderate." }, { status: 403 });
  }

  const { error } = await admin
    .from("content_submissions")
    .update({
      status: parsed.data.decision,
      rejection_reason:
        parsed.data.decision === "denied" ? parsed.data.rejectionReason?.trim() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", submissionId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await admin.from("notifications").insert({
    user_id: submission.user_id,
    title:
      parsed.data.decision === "approved"
        ? "Submission approved"
        : "Submission requires changes",
    body:
      parsed.data.decision === "approved"
        ? `Your clip for ${submission.campaigns?.title ?? "campaign"} is approved and now tracking views.`
        : `Your clip was denied: ${parsed.data.rejectionReason}`,
    href: "/my-campaigns",
  });

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    action: `submission.${parsed.data.decision}`,
    entity_type: "content_submission",
    entity_id: submissionId,
    metadata: { rejectionReason: parsed.data.rejectionReason ?? null },
  });

  return NextResponse.json({ ok: true, status: parsed.data.decision });
}

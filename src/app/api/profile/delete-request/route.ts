import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const DeleteRequestSchema = z.object({
  action: z.enum(["schedule", "cancel"]),
});

export async function POST(req: Request) {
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
  const parsed = DeleteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const deletionRequestedAt =
    parsed.data.action === "schedule" ? new Date().toISOString() : null;

  const { error } = await admin
    .from("profiles")
    .update({
      deletion_requested_at: deletionRequestedAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    action:
      parsed.data.action === "schedule"
        ? "account.deletion_scheduled"
        : "account.deletion_cancelled",
    entity_type: "profile",
    entity_id: user.id,
    metadata: { graceDays: 7 },
  });

  return NextResponse.json({ ok: true, deletionRequestedAt });
}

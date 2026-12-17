import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const UpdateProfileSchema = z.object({
  username: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/),
  displayName: z.string().min(1).max(80),
  avatarUrl: z.string().url().optional().nullable(),
  bio: z.string().max(400).default(""),
  telegramHandle: z.string().max(64).optional().nullable(),
  upiId: z.string().max(100).optional().nullable(),
  isPrivateProfile: z.boolean().default(false),
  notificationMode: z.enum(["in_app_and_email", "in_app_only", "email_only"]).default("in_app_and_email"),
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
  const parsed = UpdateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid profile fields" }, { status: 400 });
  }

  const { error } = await admin
    .from("profiles")
    .update({
      username: parsed.data.username.toLowerCase(),
      display_name: parsed.data.displayName,
      avatar_url: parsed.data.avatarUrl ?? null,
      bio: parsed.data.bio,
      telegram_handle: parsed.data.telegramHandle || null,
      upi_id: parsed.data.upiId || null,
      is_private_profile: parsed.data.isPrivateProfile,
      notification_mode: parsed.data.notificationMode,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

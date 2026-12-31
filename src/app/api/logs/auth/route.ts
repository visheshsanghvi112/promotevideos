import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { logAuthEvent } from "@/lib/logger";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const AuthLogSchema = z.object({
  eventType: z.enum([
    "login_success",
    "login_failed",
    "signup_success",
    "signup_failed",
    "magic_link_sent",
    "oauth_started",
    "logout",
    "password_updated",
  ]),
  email: z.string().max(180).optional(),
  provider: z.string().max(32).optional(),
  errorMessage: z.string().max(400).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit({ key: `authlog:${ip}`, limit: 40, windowMs: 60_000 });
  if (!rl.ok) return rl.response;

  const body = await req.json().catch(() => null);
  const parsed = AuthLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid log payload" }, { status: 400 });
  }

  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!admin) {
    return NextResponse.json({ ok: false }, { status: 200 });
  }

  // Always derive user_id server-side from verified session when available
  let userId: string | null = null;
  let sessionEmail: string | null = null;
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      userId = user.id;
      sessionEmail = user.email ?? null;
    }
  }

  await logAuthEvent({
    admin,
    userId,
    email: sessionEmail ?? parsed.data.email ?? null,
    eventType: parsed.data.eventType,
    provider: parsed.data.provider ?? "email",
    req,
    errorMessage: parsed.data.errorMessage ?? null,
    metadata: parsed.data.metadata ?? {},
  });

  return NextResponse.json({ ok: true });
}

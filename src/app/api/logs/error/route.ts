import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { logSystemError } from "@/lib/logger";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const ErrorLogSchema = z.object({
  severity: z.enum(["info", "warn", "error", "critical"]).default("error"),
  route: z.string().max(200).optional(),
  message: z.string().min(1).max(800),
  digest: z.string().max(120).optional(),
});

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = checkRateLimit({ key: `errlog:${ip}`, limit: 20, windowMs: 60_000 });
  if (!rl.ok) return rl.response;

  const body = await req.json().catch(() => null);
  const parsed = ErrorLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid error payload" }, { status: 400 });
  }

  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  let userId: string | null = null;
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  }

  await logSystemError({
    admin,
    severity: parsed.data.severity,
    source: "client",
    route: parsed.data.route ?? null,
    message: parsed.data.message,
    digest: parsed.data.digest ?? null,
    userId,
  });

  return NextResponse.json({ ok: true });
}

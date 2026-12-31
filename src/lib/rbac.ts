import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { logAuthEvent } from "@/lib/logger";

export type AppRole = "creator" | "brand" | "admin";

type AuthGuardResult =
  | {
      ok: true;
      user: User;
      role: AppRole;
      admin: SupabaseClient;
      supabase: SupabaseClient;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Authenticates the current Supabase user and verifies they hold one of the permitted roles.
 */
export async function requireRole(
  allowedRoles: AppRole[],
  forbiddenMessage: string
): Promise<AuthGuardResult> {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Supabase is not configured." }, { status: 503 }),
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required." }, { status: 401 }),
    };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const role = ((profile?.role as AppRole) ?? "creator");
  if (!allowedRoles.includes(role)) {
    await logAuthEvent({
      admin,
      userId: user.id,
      email: user.email,
      eventType: "role_denied",
      provider: "system",
      errorMessage: forbiddenMessage,
      metadata: { role, allowedRoles },
    });
    return {
      ok: false,
      response: NextResponse.json({ error: forbiddenMessage }, { status: 403 }),
    };
  }

  return { ok: true, user, role, admin, supabase };
}

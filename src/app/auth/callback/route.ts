import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const errorDesc = searchParams.get("error_description") ?? searchParams.get("error");
  const nextRaw = searchParams.get("next") ?? "/";
  const nextPath = nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";

  if (errorDesc) {
    return NextResponse.redirect(
      `${origin}/auth?error=${encodeURIComponent(errorDesc)}`
    );
  }

  const supabase = await createServerSupabase();
  if (supabase) {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        return NextResponse.redirect(
          `${origin}/auth?error=${encodeURIComponent(error.message)}`
        );
      }
    } else if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        token_hash: tokenHash,
        type,
      });
      if (error) {
        return NextResponse.redirect(
          `${origin}/auth?error=${encodeURIComponent(error.message)}`
        );
      }
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    const admin = createAdminSupabase();
    if (user && admin) {
      const { data: profile } = await admin
        .from("profiles")
        .select("onboarding_completed, role")
        .eq("id", user.id)
        .maybeSingle();
      if (profile && profile.onboarding_completed === false) {
        return NextResponse.redirect(`${origin}/onboarding`);
      }
      if (profile?.role === "brand" && nextPath === "/") {
        return NextResponse.redirect(`${origin}/brand`);
      }
      if (profile?.role === "admin" && nextPath === "/") {
        return NextResponse.redirect(`${origin}/admin`);
      }
    }
  }

  return NextResponse.redirect(`${origin}${nextPath}`);
}

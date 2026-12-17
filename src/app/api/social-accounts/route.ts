import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const ConnectSocialSchema = z.object({
  platform: z.enum(["youtube", "instagram", "tiktok", "linkedin"]),
  handle: z.string().min(2).max(80),
  profileUrl: z.string().url(),
  followersCount: z.number().int().min(0).max(500000000).default(1500),
});

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) {
    return NextResponse.json({ accounts: [] });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: accounts } = await supabase
    .from("social_accounts")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return NextResponse.json({ accounts: accounts ?? [] });
}

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = ConnectSocialSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide a valid handle and full profile URL." },
      { status: 400 }
    );
  }

  const cleanHandle = parsed.data.handle.replace(/^@/, "").trim().toLowerCase();
  // Derive deterministic immutable-style identifier for prototype uniqueness check
  const platformAccountId = `${parsed.data.platform}:${cleanHandle}`;
  const verificationCode = `VELO-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const { data: existingClaim } = await admin
    .from("social_accounts")
    .select("user_id")
    .eq("platform", parsed.data.platform)
    .eq("platform_account_id", platformAccountId)
    .maybeSingle();

  if (existingClaim && existingClaim.user_id !== user.id) {
    return NextResponse.json(
      { error: "This social account is already linked and verified by another Velo user." },
      { status: 409 }
    );
  }

  const { data: account, error } = await admin
    .from("social_accounts")
    .upsert(
      {
        user_id: user.id,
        platform: parsed.data.platform,
        platform_account_id: platformAccountId,
        handle: `@${cleanHandle}`,
        profile_url: parsed.data.profileUrl,
        followers_count: parsed.data.followersCount,
        verification_method: "bio_code",
        verification_code: verificationCode,
        status: "verified",
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: "platform,platform_account_id" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ account });
}

export async function DELETE(req: Request) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const accountId = new URL(req.url).searchParams.get("id");
  if (!accountId) {
    return NextResponse.json({ error: "Missing account id" }, { status: 400 });
  }

  const { count: activeSubs } = await admin
    .from("content_submissions")
    .select("id", { count: "exact", head: true })
    .eq("social_account_id", accountId)
    .in("status", ["pending_review", "approved", "tracking"]);

  if ((activeSubs ?? 0) > 0) {
    return NextResponse.json(
      { error: "Cannot unlink a social page while active or pending submissions are linked to it." },
      { status: 400 }
    );
  }

  const { error } = await admin
    .from("social_accounts")
    .delete()
    .eq("id", accountId)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id: campaignId } = await context.params;
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to bookmark campaigns." }, { status: 401 });
  }

  const { data: existing } = await admin
    .from("campaign_bookmarks")
    .select("id")
    .eq("user_id", user.id)
    .eq("campaign_id", campaignId)
    .maybeSingle();

  if (existing) {
    await admin.from("campaign_bookmarks").delete().eq("id", existing.id);
    return NextResponse.json({ ok: true, bookmarked: false });
  }

  const { error } = await admin.from("campaign_bookmarks").insert({
    user_id: user.id,
    campaign_id: campaignId,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, bookmarked: true });
}

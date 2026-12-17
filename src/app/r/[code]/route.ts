import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const admin = createAdminSupabase();
  const origin = new URL(req.url).origin;

  if (!admin) {
    return NextResponse.redirect(`${origin}/campaigns`);
  }

  const { data: link } = await admin
    .from("tracking_links")
    .select("id, destination_url, clicks_count")
    .eq("code", code)
    .maybeSingle();

  if (!link) {
    return NextResponse.redirect(`${origin}/campaigns`);
  }

  const referrer = req.headers.get("referer")?.slice(0, 300) ?? null;
  const ua = req.headers.get("user-agent") ?? "";
  const uaFamily = ua.includes("Mobile") ? "mobile" : "desktop";

  await Promise.all([
    admin.from("tracking_clicks").insert({
      link_id: link.id,
      referrer,
      user_agent_family: uaFamily,
    }),
    admin
      .from("tracking_links")
      .update({ clicks_count: Number(link.clicks_count ?? 0) + 1 })
      .eq("id", link.id),
  ]);

  return NextResponse.redirect(link.destination_url, { status: 302 });
}

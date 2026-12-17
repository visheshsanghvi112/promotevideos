import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const CreateLinkSchema = z.object({
  campaignId: z.string().uuid(),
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
  const parsed = CreateLinkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid campaign ID" }, { status: 400 });
  }

  const { data: existing } = await admin
    .from("tracking_links")
    .select("*")
    .eq("campaign_id", parsed.data.campaignId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ ok: true, link: existing });
  }

  const [{ data: campaign }, { data: part }] = await Promise.all([
    admin
      .from("campaigns")
      .select("id, slug, destination_url")
      .eq("id", parsed.data.campaignId)
      .single(),
    admin
      .from("campaign_participations")
      .select("id, status")
      .eq("campaign_id", parsed.data.campaignId)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }
  if (!part || part.status !== "approved") {
    return NextResponse.json(
      { error: "Join this campaign before generating a tracking link." },
      { status: 400 }
    );
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const baseDestination =
    campaign.destination_url ?? `${appUrl}/campaigns/${campaign.slug}`;
  const sep = baseDestination.includes("?") ? "&" : "?";
  const destinationUrl = `${baseDestination}${sep}utm_source=velo&utm_medium=creator&utm_campaign=${encodeURIComponent(
    campaign.slug
  )}&utm_content=${user.id.slice(0, 8)}`;

  const code = crypto.randomBytes(4).toString("hex");
  const { data: link, error } = await admin
    .from("tracking_links")
    .insert({
      code,
      campaign_id: campaign.id,
      user_id: user.id,
      destination_url: destinationUrl,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, link });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/rbac";
import { fetchYouTubeChannel } from "@/lib/youtube";

const VerifySchema = z.object({
  accountId: z.string().uuid(),
});

export async function POST(req: Request) {
  const auth = await requireRole(["creator", "admin"], "Only Creator accounts can verify social channels.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;

  const body = await req.json().catch(() => null);
  const parsed = VerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid account id" }, { status: 400 });
  }

  const { data: account } = await admin
    .from("social_accounts")
    .select("*")
    .eq("id", parsed.data.accountId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!account) {
    return NextResponse.json({ error: "Social account not found" }, { status: 404 });
  }

  if (account.status === "verified") {
    return NextResponse.json({ ok: true, account, verified: true });
  }

  if (account.platform !== "youtube") {
    return NextResponse.json(
      { error: "Automated bio verification is currently supported on YouTube channels." },
      { status: 400 }
    );
  }

  const channelId = account.platform_account_id?.startsWith("yt:")
    ? account.platform_account_id.slice(3)
    : undefined;

  const ytRes = await fetchYouTubeChannel({
    channelId,
    profileUrl: account.profile_url,
    handle: account.handle,
  });

  if (!ytRes.ok) {
    return NextResponse.json({ error: ytRes.error }, { status: 400 });
  }

  const code = (account.verification_code ?? "").trim().toUpperCase();
  if (!code || !ytRes.channel.description.toUpperCase().includes(code)) {
    return NextResponse.json(
      {
        error: `Code ${code || "VELO"} was not found in "${ytRes.channel.title}" description yet. Add it in YouTube Studio → Customization → Basic info → Description and retry.`,
      },
      { status: 400 }
    );
  }

  const { data: updated, error } = await admin
    .from("social_accounts")
    .update({
      status: "verified",
      followers_count: ytRes.channel.subscriberCount,
      total_views: ytRes.channel.viewCount,
      videos_posted: ytRes.channel.videoCount,
      last_synced_at: new Date().toISOString(),
    })
    .eq("id", account.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, verified: true, account: updated });
}

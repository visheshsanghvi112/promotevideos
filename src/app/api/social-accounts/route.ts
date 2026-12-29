import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireRole } from "@/lib/rbac";
import { fetchYouTubeChannel } from "@/lib/youtube";

const ConnectSocialSchema = z.object({
  platform: z.enum(["youtube", "instagram", "tiktok", "linkedin"]),
  handle: z.string().min(2).max(80),
  profileUrl: z.string().url(),
  followersCount: z.number().int().min(0).max(500000000).optional(),
  requireChannelMatch: z.boolean().optional(),
  requireBioVerification: z.boolean().optional(),
});

const ALLOWED_DOMAINS: Record<"youtube" | "instagram" | "tiktok" | "linkedin", string[]> = {
  youtube: ["youtube.com", "youtu.be"],
  instagram: ["instagram.com"],
  tiktok: ["tiktok.com"],
  linkedin: ["linkedin.com"],
};

function matchesPlatformDomain(
  platform: "youtube" | "instagram" | "tiktok" | "linkedin",
  profileUrl: string
): boolean {
  try {
    const host = new URL(profileUrl).hostname.toLowerCase();
    return ALLOWED_DOMAINS[platform].some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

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
  const auth = await requireRole(["creator", "admin"], "Only Creator accounts can link social channels.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;

  const body = await req.json().catch(() => null);
  const parsed = ConnectSocialSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please provide a valid handle and full profile URL." },
      { status: 400 }
    );
  }

  const { platform, handle, profileUrl, followersCount, requireChannelMatch, requireBioVerification } =
    parsed.data;

  if (!matchesPlatformDomain(platform, profileUrl)) {
    return NextResponse.json(
      { error: `Profile URL must be a valid ${ALLOWED_DOMAINS[platform][0]} link.` },
      { status: 400 }
    );
  }

  const cleanHandle = handle.replace(/^@/, "").trim().toLowerCase();
  let platformAccountId = `${platform}:${cleanHandle}`;
  let resolvedHandle = `@${cleanHandle}`;
  let resolvedFollowers = followersCount ?? 0;
  let resolvedViews = 0;
  let resolvedVideos = 0;
  let resolvedUrl = profileUrl.trim();
  let nextStatus: "pending" | "verified" = "verified";

  if (platform === "youtube" && process.env.YOUTUBE_API_KEY) {
    const ytRes = await fetchYouTubeChannel({ profileUrl, handle });
    if (ytRes.ok) {
      const ch = ytRes.channel;
      platformAccountId = `yt:${ch.channelId}`;
      resolvedHandle = ch.customUrl
        ? ch.customUrl.startsWith("@")
          ? ch.customUrl
          : `@${ch.customUrl}`
        : `@${cleanHandle}`;
      resolvedFollowers = ch.subscriberCount;
      resolvedViews = ch.viewCount;
      resolvedVideos = ch.videoCount;
      resolvedUrl = `https://www.youtube.com/channel/${ch.channelId}`;

      const { data: existingOwn } = await admin
        .from("social_accounts")
        .select("user_id, verification_code, status")
        .eq("platform", "youtube")
        .eq("platform_account_id", platformAccountId)
        .maybeSingle();

      if (existingOwn && existingOwn.user_id !== user.id) {
        return NextResponse.json(
          { error: "This YouTube channel is already claimed by another Velo user." },
          { status: 409 }
        );
      }

      const verificationCode =
        existingOwn?.verification_code ?? `VELO-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

      const bioHasCode = ch.description.toUpperCase().includes(verificationCode.toUpperCase());
      if (requireBioVerification && !bioHasCode) {
        nextStatus = "pending";
      }

      const { data: account, error } = await admin
        .from("social_accounts")
        .upsert(
          {
            user_id: user.id,
            platform: "youtube",
            platform_account_id: platformAccountId,
            handle: resolvedHandle,
            profile_url: resolvedUrl,
            followers_count: resolvedFollowers,
            total_views: resolvedViews,
            videos_posted: resolvedVideos,
            verification_method: "bio_code",
            verification_code: verificationCode,
            status: nextStatus,
            last_synced_at: new Date().toISOString(),
          },
          { onConflict: "platform,platform_account_id" }
        )
        .select("*")
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        account,
        channelTitle: ch.title,
        requiresBioCheck: nextStatus === "pending",
      });
    } else if (requireChannelMatch) {
      return NextResponse.json({ error: ytRes.error }, { status: 404 });
    }
  }

  const verificationCode = `VELO-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const { data: existingClaim } = await admin
    .from("social_accounts")
    .select("user_id")
    .eq("platform", platform)
    .eq("platform_account_id", platformAccountId)
    .maybeSingle();

  if (existingClaim && existingClaim.user_id !== user.id) {
    return NextResponse.json(
      { error: "This social account is already linked by another Velo user." },
      { status: 409 }
    );
  }

  const { data: account, error } = await admin
    .from("social_accounts")
    .upsert(
      {
        user_id: user.id,
        platform,
        platform_account_id: platformAccountId,
        handle: resolvedHandle,
        profile_url: resolvedUrl,
        followers_count: resolvedFollowers,
        verification_method: "bio_code",
        verification_code: verificationCode,
        status: nextStatus,
        last_synced_at: new Date().toISOString(),
      },
      { onConflict: "platform,platform_account_id" }
    )
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ account, requiresBioCheck: false });
}

export async function DELETE(req: Request) {
  const auth = await requireRole(["creator", "admin"], "Only Creator accounts can unlink social channels.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;

  const accountId = new URL(req.url).searchParams.get("id");
  if (!accountId) {
    return NextResponse.json({ error: "Missing account id" }, { status: 400 });
  }

  const { count: activeSubs } = await admin
    .from("content_submissions")
    .select("id", { count: "exact", head: true })
    .eq("social_account_id", accountId)
    .in("status", ["draft", "pending_review", "approved", "tracking"]);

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

export interface YouTubeChannelInfo {
  channelId: string;
  title: string;
  customUrl: string | null;
  description: string;
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
}

function extractYouTubeTarget(profileUrl?: string, handle?: string): {
  channelId?: string;
  forHandle?: string;
} {
  if (profileUrl) {
    try {
      const u = new URL(profileUrl.trim());
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts[0] === "channel" && parts[1]?.startsWith("UC")) {
        return { channelId: parts[1] };
      }
      const atPart = parts.find((p) => p.startsWith("@"));
      if (atPart) {
        return { forHandle: atPart };
      }
      if ((parts[0] === "c" || parts[0] === "user") && parts[1]) {
        return { forHandle: `@${parts[1].replace(/^@/, "")}` };
      }
      if (parts[0] && !["watch", "shorts", "playlist", "feed"].includes(parts[0])) {
        return { forHandle: `@${parts[0].replace(/^@/, "")}` };
      }
    } catch {
      // fall back to handle param
    }
  }

  if (handle?.trim()) {
    const clean = handle.trim();
    if (clean.startsWith("UC") && clean.length >= 20) {
      return { channelId: clean };
    }
    return { forHandle: clean.startsWith("@") ? clean : `@${clean}` };
  }

  return {};
}

export async function fetchYouTubeChannel(params: {
  profileUrl?: string;
  handle?: string;
  channelId?: string;
}): Promise<{ ok: true; channel: YouTubeChannelInfo } | { ok: false; error: string }> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return { ok: false, error: "YOUTUBE_API_KEY is not configured." };
  }

  const target = params.channelId
    ? { channelId: params.channelId }
    : extractYouTubeTarget(params.profileUrl, params.handle);

  if (!target.channelId && !target.forHandle) {
    return { ok: false, error: "Could not parse a valid YouTube @handle or /channel/UC... URL." };
  }

  const query = new URLSearchParams({
    part: "snippet,statistics",
    key: apiKey,
  });
  if (target.channelId) {
    query.set("id", target.channelId);
  } else if (target.forHandle) {
    query.set("forHandle", target.forHandle);
  }

  const res = await fetch(`https://www.googleapis.com/youtube/v3/channels?${query.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) {
    return { ok: false, error: `YouTube API returned HTTP ${res.status}.` };
  }

  const json = (await res.json()) as {
    items?: {
      id: string;
      snippet?: { title?: string; customUrl?: string; description?: string };
      statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
    }[];
  };

  const item = json.items?.[0];
  if (!item) {
    return { ok: false, error: "No YouTube channel found for that handle or URL." };
  }

  return {
    ok: true,
    channel: {
      channelId: item.id,
      title: item.snippet?.title ?? "YouTube Channel",
      customUrl: item.snippet?.customUrl ?? null,
      description: item.snippet?.description ?? "",
      subscriberCount: Number(item.statistics?.subscriberCount ?? 0),
      viewCount: Number(item.statistics?.viewCount ?? 0),
      videoCount: Number(item.statistics?.videoCount ?? 0),
    },
  };
}

export async function fetchYouTubeVideoStats(
  videoIds: string[]
): Promise<Map<string, { views: number; likes: number; comments: number }>> {
  const map = new Map<string, { views: number; likes: number; comments: number }>();
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey || videoIds.length === 0) return map;

  for (let i = 0; i < videoIds.length; i += 50) {
    const batch = videoIds.slice(i, i + 50);
    const url = `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${batch.join(",")}&key=${apiKey}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) continue;
    const json = (await res.json()) as {
      items?: {
        id: string;
        statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
      }[];
    };
    for (const item of json.items ?? []) {
      map.set(item.id, {
        views: Number(item.statistics?.viewCount ?? 0),
        likes: Number(item.statistics?.likeCount ?? 0),
        comments: Number(item.statistics?.commentCount ?? 0),
      });
    }
  }
  return map;
}

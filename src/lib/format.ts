export type CurrencyCode = "INR" | "USD";

/**
 * Format integer minor units (paise / cents) into display currency.
 */
export function formatMoney(
  minorAmount: number,
  currency: CurrencyCode = "INR",
  options?: { compact?: boolean; decimals?: number }
): string {
  const major = minorAmount / 100;
  const locale = currency === "INR" ? "en-IN" : "en-US";

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    notation: options?.compact ? "compact" : "standard",
    minimumFractionDigits: options?.decimals ?? (major % 1 === 0 ? 0 : 2),
    maximumFractionDigits: options?.decimals ?? 2,
  }).format(major);
}

export function formatCompactNumber(num: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(num);
}

export function maskUsername(username: string, isPrivate: boolean): string {
  if (!isPrivate || username.length <= 2) return username;
  return `${username[0]}***${username[username.length - 1]}`;
}

export function computeCumulativeEarningsMinor(params: {
  views: number;
  cpmMinor: number;
  minViews: number;
  maxPerSubmissionMinor: number;
  rewardModel: "cpm" | "fixed" | "hybrid";
  fixedRewardMinor: number;
}): number {
  const cpmPortion =
    params.views >= params.minViews
      ? Math.floor((params.views * params.cpmMinor) / 1000)
      : 0;
  const fixedPortion =
    params.rewardModel === "fixed" || params.rewardModel === "hybrid"
      ? params.fixedRewardMinor
      : 0;
  const gross = params.rewardModel === "fixed" ? fixedPortion : cpmPortion + fixedPortion;
  return Math.min(gross, params.maxPerSubmissionMinor);
}

/**
 * Extract canonical post identifier so duplicate submissions of the same video
 * (with different query params / share URLs) are blocked cleanly.
 */
export function canonicalizePostUrl(
  platform: "youtube" | "instagram" | "tiktok" | "linkedin",
  rawUrl: string
): { valid: boolean; canonicalId: string; normalizedUrl: string; error?: string } {
  try {
    const url = new URL(rawUrl.trim());
    const host = url.hostname.toLowerCase();

    if (platform === "youtube") {
      if (!host.includes("youtube.com") && !host.includes("youtu.be")) {
        return { valid: false, canonicalId: "", normalizedUrl: "", error: "URL must be a youtube.com or youtu.be link." };
      }
      let videoId = url.searchParams.get("v") ?? "";
      if (!videoId && host.includes("youtu.be")) {
        videoId = url.pathname.split("/").filter(Boolean)[0] ?? "";
      }
      if (!videoId && url.pathname.includes("/shorts/")) {
        videoId = url.pathname.split("/shorts/")[1]?.split("/")[0] ?? "";
      }
      if (!videoId) {
        return { valid: false, canonicalId: "", normalizedUrl: "", error: "Could not find a valid YouTube video or Shorts ID." };
      }
      return {
        valid: true,
        canonicalId: `yt:${videoId}`,
        normalizedUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    }

    if (platform === "instagram") {
      if (!host.includes("instagram.com")) {
        return { valid: false, canonicalId: "", normalizedUrl: "", error: "URL must be an instagram.com link." };
      }
      const match = url.pathname.match(/\/(reel|reels|p)\/([A-Za-z0-9_-]+)/);
      if (!match) {
        return { valid: false, canonicalId: "", normalizedUrl: "", error: "Expected an Instagram Reel or Post URL (/reel/... or /p/...)." };
      }
      return {
        valid: true,
        canonicalId: `ig:${match[2]}`,
        normalizedUrl: `https://www.instagram.com/reel/${match[2]}/`,
      };
    }

    if (platform === "tiktok") {
      if (!host.includes("tiktok.com")) {
        return { valid: false, canonicalId: "", normalizedUrl: "", error: "URL must be a tiktok.com link." };
      }
      const match = url.pathname.match(/\/video\/(\d+)/);
      const fallback = url.pathname.split("/").filter(Boolean).pop() ?? "";
      const id = match?.[1] || fallback;
      if (!id) {
        return { valid: false, canonicalId: "", normalizedUrl: "", error: "Could not extract TikTok video ID." };
      }
      return {
        valid: true,
        canonicalId: `tt:${id}`,
        normalizedUrl: `${url.origin}${url.pathname}`,
      };
    }

    if (platform === "linkedin") {
      if (!host.includes("linkedin.com")) {
        return { valid: false, canonicalId: "", normalizedUrl: "", error: "URL must be a linkedin.com post link." };
      }
      const urnMatch = url.pathname.match(/urn:li:(?:activity|share|ugcPost):(\d+)/) || url.pathname.match(/-(\d{15,25})-/);
      const id = urnMatch?.[1] ?? url.pathname.replace(/[^a-zA-Z0-9]/g, "").slice(-24);
      if (!id) {
        return { valid: false, canonicalId: "", normalizedUrl: "", error: "Could not extract LinkedIn post identifier." };
      }
      return {
        valid: true,
        canonicalId: `li:${id}`,
        normalizedUrl: `${url.origin}${url.pathname}`,
      };
    }

    return { valid: false, canonicalId: "", normalizedUrl: "", error: "Unsupported platform." };
  } catch {
    return { valid: false, canonicalId: "", normalizedUrl: "", error: "Please enter a valid URL starting with https://." };
  }
}

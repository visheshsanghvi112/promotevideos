import { NextResponse } from "next/server";

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

function pruneExpired(now: number) {
  if (buckets.size < 2000) return;
  for (const [key, val] of buckets.entries()) {
    if (val.resetAt <= now) buckets.delete(key);
  }
}

export function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() ?? "local";
}

/**
 * Lightweight fixed-window rate limiter for Route Handlers.
 * Note: For multi-region/high-throughput serverless deployments, back this with Upstash Redis.
 */
export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { ok: true; remaining: number } | { ok: false; response: NextResponse } {
  const now = Date.now();
  pruneExpired(now);

  const cur = buckets.get(params.key);
  if (!cur || cur.resetAt <= now) {
    buckets.set(params.key, { count: 1, resetAt: now + params.windowMs });
    return { ok: true, remaining: params.limit - 1 };
  }

  if (cur.count >= params.limit) {
    const retryAfterSec = Math.max(1, Math.ceil((cur.resetAt - now) / 1000));
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Too many requests. Please wait a moment and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(retryAfterSec) },
        }
      ),
    };
  }

  cur.count += 1;
  return { ok: true, remaining: params.limit - cur.count };
}

import type { SupabaseClient } from "@supabase/supabase-js";

export type AuthEventType =
  | "login_success"
  | "login_failed"
  | "signup_success"
  | "signup_failed"
  | "magic_link_sent"
  | "oauth_started"
  | "oauth_callback_success"
  | "oauth_callback_failed"
  | "logout"
  | "onboarding_completed"
  | "password_updated"
  | "role_denied";

export function maskEmail(email?: string | null): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.indexOf("@");
  if (at <= 0) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const maskedLocal = local.length <= 2 ? `${local[0] ?? "*"}*` : `${local.slice(0, 2)}***`;
  return `${maskedLocal}@${domain}`;
}

export function extractRequestMeta(req?: Request | null): {
  ipAddress: string | null;
  userAgent: string | null;
  countryCode: string | null;
} {
  if (!req) return { ipAddress: null, userAgent: null, countryCode: null };
  const fwd = req.headers.get("x-forwarded-for");
  const ipAddress = fwd ? fwd.split(",")[0].trim().slice(0, 64) : req.headers.get("x-real-ip")?.slice(0, 64) ?? null;
  const userAgent = req.headers.get("user-agent")?.slice(0, 260) ?? null;
  const countryCode =
    req.headers.get("x-vercel-ip-country")?.slice(0, 8) ??
    req.headers.get("cf-ipcountry")?.slice(0, 8) ??
    null;
  return { ipAddress, userAgent, countryCode };
}

/**
 * Append a privacy-safe auth/security event to public.auth_events.
 * Never throws so primary auth flows are never disrupted by logging issues.
 */
export async function logAuthEvent(params: {
  admin: SupabaseClient | null;
  userId?: string | null;
  email?: string | null;
  eventType: AuthEventType;
  provider?: string | null;
  req?: Request | null;
  errorMessage?: string | null;
  metadata?: Record<string, unknown>;
}) {
  if (!params.admin) return;
  try {
    const meta = extractRequestMeta(params.req);
    await params.admin.from("auth_events").insert({
      user_id: params.userId ?? null,
      email_masked: maskEmail(params.email),
      event_type: params.eventType,
      provider: params.provider?.slice(0, 32) ?? null,
      ip_address: meta.ipAddress,
      user_agent: meta.userAgent,
      country_code: meta.countryCode,
      error_message: params.errorMessage?.slice(0, 400) ?? null,
      metadata: params.metadata ?? {},
    });
  } catch {
    // Non-blocking audit log
  }
}

/**
 * Persist server/client/webhook runtime errors in public.system_error_logs.
 */
export async function logSystemError(params: {
  admin: SupabaseClient | null;
  severity?: "info" | "warn" | "error" | "critical";
  source: "server" | "client" | "webhook" | "cron" | "api";
  route?: string | null;
  message: string;
  digest?: string | null;
  userId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  if (!params.admin) return;
  try {
    await params.admin.from("system_error_logs").insert({
      severity: params.severity ?? "error",
      source: params.source,
      route: params.route?.slice(0, 200) ?? null,
      message: params.message.slice(0, 800),
      digest: params.digest?.slice(0, 120) ?? null,
      user_id: params.userId ?? null,
      metadata: params.metadata ?? {},
    });
  } catch {
    // Non-blocking error log
  }
}

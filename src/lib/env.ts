export const APP_NAME = "Velo";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("your-project-id")
  );
}

export function isSupabaseAdminConfigured(): boolean {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return isSupabaseConfigured() && Boolean(key && !key.includes("your-"));
}

export function isRazorpayConfigured(): boolean {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  return Boolean(
    keyId &&
      secret &&
      !keyId.includes("xxxxxxxx") &&
      !secret.includes("your_")
  );
}

export function isRazorpayWebhookConfigured(): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  return Boolean(secret && !secret.includes("your_"));
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const raw = process.env.ADMIN_EMAILS ?? "";
  const list = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export function isRazorpayXPayoutConfigured(): boolean {
  return isRazorpayConfigured() && Boolean(process.env.RAZORPAYX_ACCOUNT_NUMBER?.trim());
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function getRazorpayMode(): "live" | "test" | "unconfigured" {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? process.env.RAZORPAY_KEY_ID ?? "";
  if (!isRazorpayConfigured()) return "unconfigured";
  if (keyId.startsWith("rzp_live_")) return "live";
  return "test";
}

export function getPublicEnvStatus() {
  return {
    supabase: isSupabaseConfigured(),
    supabaseAdmin: isSupabaseAdminConfigured(),
    razorpayTest: isRazorpayConfigured(),
    razorpayMode: getRazorpayMode(),
    razorpayXPayouts: isRazorpayXPayoutConfigured(),
    razorpayWebhook: isRazorpayWebhookConfigured(),
    youtubeApi: Boolean(process.env.YOUTUBE_API_KEY),
    cronSecret: Boolean(process.env.CRON_SECRET),
    emailConfigured: isEmailConfigured(),
    adminConfigured: Boolean(process.env.ADMIN_EMAILS?.trim()),
  };
}

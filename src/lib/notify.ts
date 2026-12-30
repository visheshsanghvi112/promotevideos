import type { SupabaseClient } from "@supabase/supabase-js";
import { sendTransactionalEmail } from "./email";

export interface NotifyUserParams {
  admin: SupabaseClient;
  userId: string;
  title: string;
  body: string;
  href?: string;
}

/**
 * Unified notification dispatcher that respects user notification_mode
 * (`in_app_and_email`, `in_app_only`, `email_only`).
 * Dispatches real emails via Resend when RESEND_API_KEY is configured.
 */
export async function notifyUser({ admin, userId, title, body, href = "/" }: NotifyUserParams) {
  try {
    const [{ data: profile }, { data: authData }] = await Promise.all([
      admin.from("profiles").select("notification_mode").eq("id", userId).maybeSingle(),
      admin.auth.admin.getUserById(userId),
    ]);

    const mode = profile?.notification_mode ?? "in_app_and_email";

    if (mode !== "email_only") {
      await admin.from("notifications").insert({
        user_id: userId,
        title,
        body,
        href,
      });
    }

    if (mode !== "in_app_only" && authData?.user?.email) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
      const linkUrl = href.startsWith("http") ? href : `${appUrl}${href}`;
      await sendTransactionalEmail({
        to: authData.user.email,
        subject: `[Velo] ${title}`,
        text: `${body}\n\nOpen in Velo: ${linkUrl}`,
      });
    }
  } catch {
    // Non-blocking: never fail primary transactional operation on notification errors
  }
}

/**
 * Award referral reward record (₹100 pending) the first time a referred creator
 * earns verified rewards. Preserves double-entry ledger balance until operator settlement.
 */
export async function maybeRecordReferralReward(
  admin: SupabaseClient,
  referredUserId: string,
  submissionId: string
) {
  try {
    const { data: profile } = await admin
      .from("profiles")
      .select("referred_by_user_id")
      .eq("id", referredUserId)
      .maybeSingle();

    if (!profile?.referred_by_user_id) return;

    const { error } = await admin.from("referral_rewards").insert({
      referrer_id: profile.referred_by_user_id,
      referred_user_id: referredUserId,
      submission_id: submissionId,
      bonus_minor: 10000, // ₹100.00
      status: "pending",
    });

    if (!error) {
      await notifyUser({
        admin,
        userId: profile.referred_by_user_id,
        title: "Referral bonus unlocked!",
        body: "A creator you referred earned their first verified payout — ₹100.00 referral reward is queued in your Settings.",
        href: "/settings",
      });
    }
  } catch {
    // Unique constraint on referred_user_id ensures at-most-once bonus
  }
}

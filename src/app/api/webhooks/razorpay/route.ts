import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { logSystemError } from "@/lib/logger";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";

export async function POST(req: Request) {
  const admin = createAdminSupabase();
  if (!admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    await logSystemError({
      admin,
      severity: "warn",
      source: "webhook",
      route: "/api/webhooks/razorpay",
      message: "Invalid Razorpay webhook signature rejected",
    });
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Malformed JSON webhook body" }, { status: 400 });
  }

  const payloadObj = payload?.payload as {
    payment?: { entity?: { id?: string; order_id?: string } };
    payout?: { entity?: { id?: string; reference_id?: string; status_details?: { description?: string } } };
  } | undefined;

  const paymentObj = payloadObj?.payment?.entity;
  const payoutObj = payloadObj?.payout?.entity;
  const eventId = req.headers.get("x-razorpay-event-id") ?? paymentObj?.id ?? payoutObj?.id ?? `${Date.now()}`;
  const eventType = typeof payload?.event === "string" ? payload.event : "unknown";

  // Idempotent replay check
  const { error: whErr } = await admin.from("payment_webhooks").insert({
    provider: "razorpay",
    event_id: eventId,
    event_type: eventType,
    payload,
  });

  if (whErr?.code === "23505") {
    return NextResponse.json({ ok: true, status: "duplicate_ignored" });
  }

  // Brand Checkout funding event
  if (eventType === "payment.captured") {
    const providerOrderId = paymentObj?.order_id;
    const providerPaymentId = paymentObj?.id;

    if (providerOrderId && providerPaymentId) {
      const { data: order } = await admin
        .from("payment_orders")
        .select("id")
        .eq("provider_order_id", providerOrderId)
        .maybeSingle();

      if (order) {
        await admin.rpc("fund_campaign_escrow", {
          p_payment_order_id: order.id,
          p_provider_payment_id: providerPaymentId,
          p_idempotency_key: `rzp_wh_${providerPaymentId}`,
        });
      }
    }
  }

  // RazorpayX Creator Payout lifecycle events
  if (eventType === "payout.processed" || eventType === "payout.reversed" || eventType === "payout.failed") {
    const payoutId = payoutObj?.id;
    const refWithdrawalId = payoutObj?.reference_id;
    const outcome = eventType === "payout.processed" ? "settled" : "failed";

    if (payoutId || refWithdrawalId) {
      let wdQuery = admin.from("withdrawal_requests").select("id");
      if (refWithdrawalId) wdQuery = wdQuery.eq("id", refWithdrawalId);
      else if (payoutId) wdQuery = wdQuery.eq("provider_ref", payoutId);

      const { data: wd } = await wdQuery.maybeSingle();
      if (wd) {
        await admin.rpc("finalize_withdrawal", {
          p_withdrawal_id: wd.id,
          p_outcome: outcome,
          p_provider_ref: payoutId ?? "razorpayx_webhook",
        });
        if (outcome === "failed" && payoutObj?.status_details?.description) {
          await admin
            .from("withdrawal_requests")
            .update({ failure_reason: payoutObj.status_details.description })
            .eq("id", wd.id);
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}

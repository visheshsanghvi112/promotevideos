import { NextResponse } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/server";
import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";

export async function POST(req: Request) {
  const admin = createAdminSupabase();
  if (!admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Malformed JSON webhook body" }, { status: 400 });
  }

  const paymentObj = (payload?.payload as { payment?: { entity?: { id?: string; order_id?: string } } } | undefined)
    ?.payment?.entity;
  const eventId = req.headers.get("x-razorpay-event-id") ?? paymentObj?.id ?? `${Date.now()}`;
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

  return NextResponse.json({ ok: true });
}

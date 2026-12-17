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

  const payload = JSON.parse(rawBody);
  const eventId = req.headers.get("x-razorpay-event-id") ?? payload?.payload?.payment?.entity?.id ?? `${Date.now()}`;
  const eventType = payload?.event ?? "unknown";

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
    const paymentEntity = payload?.payload?.payment?.entity;
    const providerOrderId = paymentEntity?.order_id;
    const providerPaymentId = paymentEntity?.id;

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

import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { verifyRazorpayPaymentSignature } from "@/lib/razorpay";

const VerifySchema = z.object({
  razorpay_order_id: z.string().min(5),
  razorpay_payment_id: z.string().min(5),
  razorpay_signature: z.string().min(10),
});

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = VerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment verification payload" }, { status: 400 });
  }

  const isValid = verifyRazorpayPaymentSignature({
    orderId: parsed.data.razorpay_order_id,
    paymentId: parsed.data.razorpay_payment_id,
    signature: parsed.data.razorpay_signature,
  });

  if (!isValid) {
    return NextResponse.json({ error: "Invalid Razorpay signature" }, { status: 400 });
  }

  const { data: order } = await admin
    .from("payment_orders")
    .select("id, org_id")
    .eq("provider_order_id", parsed.data.razorpay_order_id)
    .single();

  if (!order) {
    return NextResponse.json({ error: "Payment order not found" }, { status: 404 });
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).single(),
    admin
      .from("org_members")
      .select("member_role")
      .eq("org_id", order.org_id)
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (!membership && profile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden: order belongs to another workspace" }, { status: 403 });
  }

  const { data: rpcRes, error: rpcErr } = await admin.rpc("fund_campaign_escrow", {
    p_payment_order_id: order.id,
    p_provider_payment_id: parsed.data.razorpay_payment_id,
    p_idempotency_key: `rzp_verify_${parsed.data.razorpay_payment_id}`,
  });

  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, result: rpcRes });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { getRazorpayClient } from "@/lib/razorpay";
import { isRazorpayConfigured } from "@/lib/env";

const CreateOrderSchema = z.object({
  campaignId: z.string().uuid(),
  poolInr: z.number().min(500).max(10000000),
});

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }
  if (!isRazorpayConfigured()) {
    return NextResponse.json(
      { error: "Add NEXT_PUBLIC_RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (Test Mode) in .env.local." },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = CreateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid funding amount (min ₹500)." }, { status: 400 });
  }

  const { data: campaign } = await admin
    .from("campaigns")
    .select("id, org_id, title, status")
    .eq("id", parsed.data.campaignId)
    .single();

  if (!campaign) {
    return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
  }
  if (["ended", "completed", "cancelled"].includes(campaign.status)) {
    return NextResponse.json(
      { error: "Ended or cancelled campaigns cannot receive new funding." },
      { status: 400 }
    );
  }

  const { data: member } = await admin
    .from("org_members")
    .select("member_role")
    .eq("org_id", campaign.org_id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!member) {
    return NextResponse.json({ error: "Forbidden: not a member of this brand workspace" }, { status: 403 });
  }

  // Server-authoritative fee calculation (10% platform fee + 18% GST on fee)
  const poolMinor = Math.round(parsed.data.poolInr * 100);
  const feeMinor = Math.round(poolMinor * 0.1);
  const taxMinor = Math.round(feeMinor * 0.18);
  const totalMinor = poolMinor + feeMinor + taxMinor;

  if (totalMinor < 100) {
    return NextResponse.json({ error: "Minimum Razorpay order amount is 100 paise." }, { status: 400 });
  }

  let rzpOrder: { id: string };
  try {
    const razorpay = getRazorpayClient();
    rzpOrder = await razorpay.orders.create({
      amount: totalMinor,
      currency: "INR",
      receipt: `camp_${campaign.id.slice(0, 8)}_${Date.now().toString().slice(-6)}`,
      notes: {
        campaignId: campaign.id,
        orgId: campaign.org_id,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create Razorpay order";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  const { data: orderRow, error } = await admin
    .from("payment_orders")
    .insert({
      org_id: campaign.org_id,
      campaign_id: campaign.id,
      provider: "razorpay",
      provider_order_id: rzpOrder.id,
      currency: "INR",
      pool_minor: poolMinor,
      fee_minor: feeMinor,
      tax_minor: taxMinor,
      total_minor: totalMinor,
      status: "created",
    })
    .select("*")
    .single();

  if (error || !orderRow) {
    return NextResponse.json({ error: error?.message ?? "Could not store order" }, { status: 500 });
  }

  return NextResponse.json({
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
    orderId: rzpOrder.id,
    amount: totalMinor,
    currency: "INR",
    internalOrderId: orderRow.id,
    campaignTitle: campaign.title,
    breakdown: {
      poolMinor,
      feeMinor,
      taxMinor,
      totalMinor,
    },
  });
}

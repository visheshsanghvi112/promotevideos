import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const MIN_WITHDRAWAL_MINOR = 50000; // ₹500.00

const WithdrawSchema = z.object({
  amountInr: z.number().min(500).max(500000),
  rail: z.enum(["upi", "bank_imps", "usdc_test"]),
  destination: z.string().min(4).max(120),
  idempotencyKey: z.string().min(8).max(100),
});

function maskDestination(dest: string): string {
  const clean = dest.trim();
  if (clean.length <= 6) return "******";
  return `${clean.slice(0, 3)}***${clean.slice(-4)}`;
}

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
  const parsed = WithdrawSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Minimum withdrawal is ₹500. Provide a valid UPI ID, account, or wallet." },
      { status: 400 }
    );
  }

  const amountMinor = Math.round(parsed.data.amountInr * 100);
  if (amountMinor < MIN_WITHDRAWAL_MINOR) {
    return NextResponse.json({ error: "Minimum withdrawal is ₹500.00" }, { status: 400 });
  }

  const { data: rpcRes, error } = await admin.rpc("request_withdrawal_lock", {
    p_user_id: user.id,
    p_currency: "INR",
    p_amount_minor: amountMinor,
    p_rail: parsed.data.rail,
    p_destination_masked: maskDestination(parsed.data.destination),
    p_idempotency_key: `${user.id}_${parsed.data.idempotencyKey}`,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, result: rpcRes });
}

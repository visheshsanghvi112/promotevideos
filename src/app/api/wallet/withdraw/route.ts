import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import { initiateRazorpayXPayout } from "@/lib/razorpayx";

const MIN_WITHDRAWAL_MINOR = 50000; // ₹500.00

const WithdrawSchema = z
  .object({
    amountInr: z.number().min(500).max(500000),
    rail: z.enum(["razorpay_upi", "razorpay_imps"]),
    destination: z.string().trim().min(4).max(100),
    ifsc: z.string().trim().max(15).optional(),
    idempotencyKey: z.string().min(8).max(100),
  })
  .superRefine((val, ctx) => {
    if (val.rail === "razorpay_upi") {
      if (!/^[a-zA-Z0-9.\-_]{2,100}@[a-zA-Z]{2,32}$/.test(val.destination)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid UPI ID (e.g., name@okhdfcbank).",
        });
      }
    } else {
      if (!/^[0-9]{6,20}$/.test(val.destination)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid bank account number (6–20 digits).",
        });
      }
      if (!val.ifsc || !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(val.ifsc)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter a valid 11-character IFSC code (e.g., HDFC0001234).",
        });
      }
    }
  });

function maskDestination(rail: "razorpay_upi" | "razorpay_imps", dest: string, ifsc?: string): string {
  const clean = dest.trim();
  if (rail === "razorpay_upi") {
    const [user, handle] = clean.split("@");
    const maskedUser = user.length <= 2 ? "**" : `${user.slice(0, 2)}***`;
    return `${maskedUser}@${handle}`;
  }
  const maskedAcct = clean.length <= 4 ? "****" : `••••${clean.slice(-4)}`;
  return `${maskedAcct}${ifsc ? ` (${ifsc.toUpperCase()})` : ""}`;
}

export async function POST(req: Request) {
  const auth = await requireRole(
    ["creator", "admin"],
    "Only Creator accounts can initiate Razorpay earnings withdrawals."
  );
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;
  const rl = checkRateLimit({ key: `withdraw:${user.id}`, limit: 5, windowMs: 60_000 });
  if (!rl.ok) return rl.response;

  const body = await req.json().catch(() => null);
  const parsed = WithdrawSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Provide valid Razorpay payout details (min ₹500)." },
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
    p_destination_masked: maskDestination(parsed.data.rail, parsed.data.destination, parsed.data.ifsc),
    p_idempotency_key: `${user.id}_${parsed.data.idempotencyKey}`,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const withdrawalId = (rpcRes as { withdrawal_id?: string } | null)?.withdrawal_id;
  if (!withdrawalId) {
    return NextResponse.json({ ok: true, result: rpcRes });
  }

  const { data: prof } = await admin
    .from("profiles")
    .select("display_name, username")
    .eq("id", user.id)
    .single();

  const payoutResult = await initiateRazorpayXPayout({
    withdrawalId,
    userId: user.id,
    name: prof?.display_name || prof?.username || "Velo Creator",
    email: user.email ?? "creator@velo.local",
    rail: parsed.data.rail,
    destination: parsed.data.destination,
    ifsc: parsed.data.ifsc,
    amountMinor,
  });

  if (!payoutResult.ok) {
    await admin.rpc("finalize_withdrawal", {
      p_withdrawal_id: withdrawalId,
      p_outcome: "failed",
      p_provider_ref: "rzpx_api_rejected",
    });
    await admin
      .from("withdrawal_requests")
      .update({ failure_reason: payoutResult.error })
      .eq("id", withdrawalId);

    return NextResponse.json({ error: payoutResult.error }, { status: 502 });
  }

  await admin
    .from("withdrawal_requests")
    .update({
      provider_contact_id: payoutResult.contactId,
      provider_fund_account_id: payoutResult.fundAccountId,
      provider_ref: payoutResult.payoutId,
      status: payoutResult.status === "processed" ? "processing" : payoutResult.status === "processing" ? "processing" : "pending_approval",
    })
    .eq("id", withdrawalId);

  if (payoutResult.status === "processed") {
    await admin.rpc("finalize_withdrawal", {
      p_withdrawal_id: withdrawalId,
      p_outcome: "settled",
      p_provider_ref: payoutResult.payoutId,
    });
  }

  return NextResponse.json({
    ok: true,
    result: rpcRes,
    payout: {
      mode: payoutResult.mode,
      providerRef: payoutResult.payoutId,
      status: payoutResult.status,
    },
  });
}

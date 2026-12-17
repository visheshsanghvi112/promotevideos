import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const AdminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("release_pending"),
    userId: z.string().uuid(),
    amountMinor: z.number().int().positive(),
  }),
  z.object({
    action: z.literal("finalize_withdrawal"),
    withdrawalId: z.string().uuid(),
    outcome: z.enum(["settled", "failed"]),
  }),
]);

export async function GET() {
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

  const [{ data: entries }, { data: withdrawals }, { data: pendingWallets }] = await Promise.all([
    admin.from("ledger_entries").select("direction, amount_minor"),
    admin
      .from("withdrawal_requests")
      .select("*, profiles(username)")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("wallet_accounts")
      .select("owner_id, balance_minor, profiles:owner_id(username)")
      .eq("owner_type", "user")
      .eq("bucket", "pending")
      .gt("balance_minor", 0),
  ]);

  let totalDebitsMinor = 0;
  let totalCreditsMinor = 0;
  for (const e of entries ?? []) {
    if (e.direction === "debit") totalDebitsMinor += Number(e.amount_minor);
    else totalCreditsMinor += Number(e.amount_minor);
  }

  return NextResponse.json({
    reconciliation: {
      totalDebitsMinor,
      totalCreditsMinor,
      balanced: totalDebitsMinor === totalCreditsMinor,
      entryCount: (entries ?? []).length,
    },
    withdrawals: withdrawals ?? [],
    pendingCreatorBalances: pendingWallets ?? [],
  });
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

  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Admin workspace required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = AdminActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid admin action" }, { status: 400 });
  }

  if (parsed.data.action === "release_pending") {
    const { data, error } = await admin.rpc("release_user_pending_balance", {
      p_user_id: parsed.data.userId,
      p_currency: "INR",
      p_amount_minor: parsed.data.amountMinor,
      p_idempotency_key: `admin_rel_${parsed.data.userId}_${Date.now()}`,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, result: data });
  }

  const { data, error } = await admin.rpc("finalize_withdrawal", {
    p_withdrawal_id: parsed.data.withdrawalId,
    p_outcome: parsed.data.outcome,
    p_provider_ref:
      parsed.data.outcome === "settled"
        ? `rzpx_test_${Math.random().toString(36).slice(2, 10)}`
        : "test_bank_timeout",
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, result: data });
}

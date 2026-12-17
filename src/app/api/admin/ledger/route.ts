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
  z.object({
    action: z.literal("scan_fraud"),
  }),
  z.object({
    action: z.literal("resolve_fraud"),
    flagId: z.string().uuid(),
    decision: z.enum(["cleared", "confirmed_abuse"]),
    notes: z.string().max(500).optional(),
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

  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") {
    return NextResponse.json({ error: "Admin workspace required" }, { status: 403 });
  }

  const [{ data: entries }, { data: withdrawals }, { data: pendingWallets }, { data: flags }, { data: logs }] =
    await Promise.all([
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
      admin.from("fraud_flags").select("*").order("created_at", { ascending: false }).limit(30),
      admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(30),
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
    fraudFlags: flags ?? [],
    auditLogs: logs ?? [],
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
    await admin.from("audit_logs").insert({
      actor_id: user.id,
      action: "wallet.release_pending",
      entity_type: "user",
      entity_id: parsed.data.userId,
      metadata: data ?? {},
    });
    return NextResponse.json({ ok: true, result: data });
  }

  if (parsed.data.action === "scan_fraud") {
    const { data: subs } = await admin
      .from("content_submissions")
      .select("id, current_views, likes_count, comments_count")
      .in("status", ["approved", "tracking"])
      .gte("current_views", 10000);

    let created = 0;
    for (const s of subs ?? []) {
      const views = Number(s.current_views ?? 0);
      const engagement = Number(s.likes_count ?? 0) + Number(s.comments_count ?? 0);
      const ratio = views > 0 ? engagement / views : 0;

      if (ratio < 0.005) {
        const { data: existing } = await admin
          .from("fraud_flags")
          .select("id")
          .eq("entity_type", "submission")
          .eq("entity_id", s.id)
          .in("status", ["open", "under_review"])
          .maybeSingle();

        if (!existing) {
          await admin.from("fraud_flags").insert({
            entity_type: "submission",
            entity_id: s.id,
            risk_score: 75,
            reason_codes: ["LOW_ENGAGEMENT_OUTLIER"],
            status: "open",
          });
          created += 1;
        }
      }
    }

    return NextResponse.json({ ok: true, flagsCreated: created });
  }

  if (parsed.data.action === "resolve_fraud") {
    const { data: flag } = await admin
      .from("fraud_flags")
      .select("*")
      .eq("id", parsed.data.flagId)
      .single();

    if (!flag) {
      return NextResponse.json({ error: "Fraud flag not found" }, { status: 404 });
    }

    if (parsed.data.decision === "confirmed_abuse" && flag.entity_type === "submission") {
      const { data: clawRes, error: clawErr } = await admin.rpc("clawback_submission_earnings", {
        p_submission_id: flag.entity_id,
        p_reason: parsed.data.notes ?? "Confirmed inorganic traffic",
        p_idempotency_key: `claw_${flag.id}`,
      });
      if (clawErr) return NextResponse.json({ error: clawErr.message }, { status: 500 });
      await admin.from("audit_logs").insert({
        actor_id: user.id,
        action: "fraud.clawback",
        entity_type: "submission",
        entity_id: flag.entity_id,
        metadata: clawRes ?? {},
      });
    }

    await admin
      .from("fraud_flags")
      .update({
        status: parsed.data.decision,
        resolution_notes: parsed.data.notes ?? null,
        resolved_by: user.id,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", flag.id);

    return NextResponse.json({ ok: true, decision: parsed.data.decision });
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

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    action: `withdrawal.${parsed.data.outcome}`,
    entity_type: "withdrawal_request",
    entity_id: parsed.data.withdrawalId,
    metadata: data ?? {},
  });

  return NextResponse.json({ ok: true, result: data });
}

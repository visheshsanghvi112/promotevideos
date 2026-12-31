import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { notifyUser } from "@/lib/notify";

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
    providerRef: z.string().trim().max(120).optional(),
    failureReason: z.string().trim().max(300).optional(),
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
  z.object({
    action: z.literal("review_verification"),
    requestId: z.string().uuid(),
    decision: z.enum(["approved", "rejected"]),
    notes: z.string().max(500).optional(),
  }),
  z.object({
    action: z.literal("reply_ticket"),
    ticketId: z.string().uuid(),
    status: z.enum(["in_progress", "resolved", "closed"]),
    response: z.string().trim().min(2).max(2000),
  }),
  z.object({
    action: z.literal("run_deletions"),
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

  const [
    { data: entries },
    { data: withdrawals },
    { data: pendingWallets },
    { data: flags },
    { data: logs },
    { data: verifications },
    { data: tickets },
    { data: authEvents },
    { data: errorLogs },
  ] = await Promise.all([
    admin.from("ledger_entries").select("direction, amount_minor"),
    admin
      .from("withdrawal_requests")
      .select("*, profiles!withdrawal_requests_user_id_fkey(username)")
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
    admin
      .from("verification_requests")
      .select("*, profiles!verification_requests_user_id_fkey(username)")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("support_tickets")
      .select("*, profiles!support_tickets_user_id_fkey(username)")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("auth_events")
      .select("id, event_type, email_masked, provider, ip_address, country_code, user_agent, error_message, created_at")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("system_error_logs")
      .select("id, severity, source, route, message, digest, created_at")
      .order("created_at", { ascending: false })
      .limit(30),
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
    verificationRequests: verifications ?? [],
    supportTickets: tickets ?? [],
    authEvents: authEvents ?? [],
    systemErrorLogs: errorLogs ?? [],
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
    await notifyUser({
      admin,
      userId: parsed.data.userId,
      title: "Earnings released to Available",
      body: "Your pending hold balance is now available to withdraw directly via Razorpay.",
      href: "/wallet",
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
      const { data: subRow } = await admin
        .from("content_submissions")
        .select("user_id")
        .eq("id", flag.entity_id)
        .maybeSingle();

      const { data: clawRes, error: clawErr } = await admin.rpc("clawback_submission_earnings", {
        p_submission_id: flag.entity_id,
        p_reason: parsed.data.notes ?? "Confirmed inorganic traffic",
        p_idempotency_key: `claw_${flag.id}`,
      });
      if (clawErr) return NextResponse.json({ error: clawErr.message }, { status: 500 });

      if (subRow?.user_id) {
        await admin.rpc("award_creator_xp", {
          p_user_id: subRow.user_id,
          p_xp_delta: -200,
          p_reputation_delta: -15,
        });
        await notifyUser({
          admin,
          userId: subRow.user_id,
          title: "Submission flagged & clawed back",
          body: parsed.data.notes ?? "Confirmed inorganic traffic led to a reward reversal.",
          href: "/my-campaigns",
        });
      }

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

  if (parsed.data.action === "review_verification") {
    const { data: vReq } = await admin
      .from("verification_requests")
      .select("*")
      .eq("id", parsed.data.requestId)
      .single();

    if (!vReq) {
      return NextResponse.json({ error: "Verification request not found" }, { status: 404 });
    }

    await admin
      .from("verification_requests")
      .update({
        status: parsed.data.decision,
        reviewer_notes: parsed.data.notes ?? null,
        reviewed_by: user.id,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", vReq.id);

    const nextEntityStatus = parsed.data.decision === "approved" ? "verified" : "unverified";
    if (vReq.subject_type === "creator_kyc") {
      await admin.from("profiles").update({ kyc_status: nextEntityStatus }).eq("id", vReq.user_id);
      if (parsed.data.decision === "approved") {
        await admin.rpc("award_creator_xp", {
          p_user_id: vReq.user_id,
          p_xp_delta: 250,
          p_reputation_delta: 5,
        });
      }
    } else if (vReq.org_id) {
      await admin.from("organizations").update({ kyb_status: nextEntityStatus }).eq("id", vReq.org_id);
    }

    await admin.from("audit_logs").insert({
      actor_id: user.id,
      action: `verification.${parsed.data.decision}`,
      entity_type: vReq.subject_type,
      entity_id: vReq.id,
      metadata: { notes: parsed.data.notes ?? null },
    });

    await notifyUser({
      admin,
      userId: vReq.user_id,
      title:
        parsed.data.decision === "approved"
          ? `${vReq.subject_type === "creator_kyc" ? "KYC" : "KYB"} verification approved`
          : `${vReq.subject_type === "creator_kyc" ? "KYC" : "KYB"} verification requires updates`,
      body:
        parsed.data.decision === "approved"
          ? "Your identity/business verification badge is now active."
          : `Reviewer note: ${parsed.data.notes || "Please upload a clearer valid document."}`,
      href: "/settings",
    });

    return NextResponse.json({ ok: true, decision: parsed.data.decision });
  }

  if (parsed.data.action === "reply_ticket") {
    const { data: ticket, error } = await admin
      .from("support_tickets")
      .update({
        status: parsed.data.status,
        admin_response: parsed.data.response,
        resolved_by: user.id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", parsed.data.ticketId)
      .select("id, user_id, subject")
      .single();

    if (error || !ticket) {
      return NextResponse.json({ error: error?.message ?? "Ticket not found" }, { status: 404 });
    }

    await admin.from("audit_logs").insert({
      actor_id: user.id,
      action: `support.ticket_${parsed.data.status}`,
      entity_type: "support_ticket",
      entity_id: ticket.id,
      metadata: { status: parsed.data.status },
    });

    await notifyUser({
      admin,
      userId: ticket.user_id,
      title: `Support reply: ${ticket.subject}`,
      body: parsed.data.response,
      href: "/support",
    });

    return NextResponse.json({ ok: true, ticket });
  }

  if (parsed.data.action === "run_deletions") {
    const { data, error } = await admin.rpc("execute_due_account_deletions", { p_grace_days: 7 });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, result: data });
  }

  // finalize_withdrawal with real operator UTR / reference support
  const finalRef =
    parsed.data.providerRef?.trim() ||
    (parsed.data.outcome === "settled"
      ? `MANUAL_UTR_${parsed.data.withdrawalId.slice(0, 8).toUpperCase()}`
      : "OPERATOR_REVERTED");

  const { data: wdRow, error } = await admin.rpc("finalize_withdrawal", {
    p_withdrawal_id: parsed.data.withdrawalId,
    p_outcome: parsed.data.outcome,
    p_provider_ref: finalRef,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await admin
    .from("withdrawal_requests")
    .update({
      settled_by: user.id,
      ...(parsed.data.outcome === "failed" && parsed.data.failureReason
        ? { failure_reason: parsed.data.failureReason }
        : {}),
    })
    .eq("id", parsed.data.withdrawalId);

  const { data: wd } = await admin
    .from("withdrawal_requests")
    .select("user_id, amount_minor")
    .eq("id", parsed.data.withdrawalId)
    .maybeSingle();

  if (wd?.user_id) {
    await notifyUser({
      admin,
      userId: wd.user_id,
      title: parsed.data.outcome === "settled" ? "Withdrawal settled!" : "Withdrawal failed & reverted",
      body:
        parsed.data.outcome === "settled"
          ? `Your withdrawal of ₹${(Number(wd.amount_minor) / 100).toFixed(2)} has settled (Ref: ${finalRef}).`
          : `Your payout was reverted safely to Available balance.${parsed.data.failureReason ? ` Reason: ${parsed.data.failureReason}` : ""}`,
      href: "/wallet",
    });
  }

  await admin.from("audit_logs").insert({
    actor_id: user.id,
    action: `withdrawal.${parsed.data.outcome}`,
    entity_type: "withdrawal_request",
    entity_id: parsed.data.withdrawalId,
    metadata: { providerRef: finalRef, ...(wdRow ?? {}) },
  });

  return NextResponse.json({ ok: true, result: wdRow, providerRef: finalRef });
}

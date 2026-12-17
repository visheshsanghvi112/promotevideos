/**
 * Live ACID Ledger & Edge-Case Verification Suite
 * Exercises all PostgreSQL double-entry RPCs in Supabase against an isolated
 * temporary user/campaign and removes all test rows cleanly at the end.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  return Object.fromEntries(
    fs
      .readFileSync(".env.local", "utf8")
      .split("\n")
      .filter((l) => l && !l.startsWith("#") && l.includes("="))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
      })
  );
}

async function main() {
  const env = loadEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  assert.ok(url && serviceKey && !serviceKey.includes("your-"), "Missing live Supabase credentials in .env.local");

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const testEmail = `ledger_test_${Date.now()}@example.com`;
  const { data: createdUser, error: userErr } = await admin.auth.admin.createUser({
    email: testEmail,
    password: "TestPassword123!",
    email_confirm: true,
    user_metadata: { username: `test_${Date.now().toString().slice(-6)}`, role: "creator" },
  });
  assert.ifError(userErr);
  const userId = createdUser.user.id;
  const createdTxIds = [];
  let orgId = null;
  let campaignId = null;

  try {
    // 1. Verify signup trigger provisioned 4 INR wallet buckets
    const { data: wallets } = await admin
      .from("wallet_accounts")
      .select("bucket, balance_minor")
      .eq("owner_type", "user")
      .eq("owner_id", userId);
    assert.equal(wallets.length, 4, "Signup trigger must create 4 wallet buckets");

    // 2. Create Org + Campaign + Budget + PaymentOrder
    const { data: org } = await admin
      .from("organizations")
      .insert({ owner_id: userId, name: "Ledger Test Brand", slug: `lt-${Date.now()}` })
      .select("id")
      .single();
    orgId = org.id;

    const { data: camp } = await admin
      .from("campaigns")
      .insert({
        org_id: orgId,
        slug: `lt-camp-${Date.now()}`,
        title: "Ledger Test Campaign",
        description: "Test",
        status: "pending_funding",
        cpm_minor: 20000, // ₹200 CPM
        min_views: 5000,
        max_per_submission_minor: 200000, // ₹2,000 cap/clip
        max_per_creator_minor: 300000, // ₹3,000 cap/creator
      })
      .select("id")
      .single();
    campaignId = camp.id;

    await admin.from("campaign_budgets").insert({
      campaign_id: campaignId,
      currency: "INR",
      funded_pool_minor: 0,
      remaining_pool_minor: 0,
    });

    const { data: order } = await admin
      .from("payment_orders")
      .insert({
        org_id: orgId,
        campaign_id: campaignId,
        provider_order_id: `order_test_${Date.now()}`,
        pool_minor: 250000, // ₹2,500 pool
        fee_minor: 25000,
        tax_minor: 4500,
        total_minor: 279500,
      })
      .select("id")
      .single();

    // 3. Fund escrow & test idempotency
    const { data: fund1, error: fErr1 } = await admin.rpc("fund_campaign_escrow", {
      p_payment_order_id: order.id,
      p_provider_payment_id: "pay_test_1",
      p_idempotency_key: `fund_key_${order.id}`,
    });
    assert.ifError(fErr1);
    assert.equal(fund1.status, "funded");
    createdTxIds.push(fund1.tx_id);

    const { data: fundDup } = await admin.rpc("fund_campaign_escrow", {
      p_payment_order_id: order.id,
      p_provider_payment_id: "pay_test_1",
      p_idempotency_key: `fund_key_${order.id}`,
    });
    assert.equal(fundDup.status, "already_processed");

    // 4. Social + Participation + Submission
    const { data: soc } = await admin
      .from("social_accounts")
      .insert({
        user_id: userId,
        platform: "youtube",
        platform_account_id: `yt:test_${Date.now()}`,
        handle: "@test",
        profile_url: "https://youtube.com/@test",
      })
      .select("id")
      .single();

    const { data: part } = await admin
      .from("campaign_participations")
      .insert({ campaign_id: campaignId, user_id: userId, status: "approved" })
      .select("id")
      .single();

    const { data: sub } = await admin
      .from("content_submissions")
      .insert({
        participation_id: part.id,
        campaign_id: campaignId,
        user_id: userId,
        social_account_id: soc.id,
        platform: "youtube",
        post_url: "https://www.youtube.com/watch?v=test123",
        canonical_post_id: "yt:test123",
        status: "approved",
      })
      .select("id")
      .single();

    // 5. Below min_views (3,000 < 5,000) => ₹0 accrued
    const { data: snap1 } = await admin.rpc("record_view_snapshot_and_accrue", {
      p_submission_id: sub.id,
      p_idempotency_key: `s1_${sub.id}`,
      p_views: 3000,
      p_likes: 100,
      p_comments: 10,
      p_shares: 5,
    });
    assert.equal(snap1.delta_minor, 0);

    // 6. Cross min_views (6,000 views @ ₹200 CPM => ₹1,200 = 120,000 paise)
    const { data: snap2 } = await admin.rpc("record_view_snapshot_and_accrue", {
      p_submission_id: sub.id,
      p_idempotency_key: `s2_${sub.id}`,
      p_views: 6000,
      p_likes: 250,
      p_comments: 20,
      p_shares: 10,
    });
    assert.equal(snap2.delta_minor, 120000);

    // Duplicate snapshot idempotency => 0 delta
    const { data: snap2Dup } = await admin.rpc("record_view_snapshot_and_accrue", {
      p_submission_id: sub.id,
      p_idempotency_key: `s2_${sub.id}`,
      p_views: 6000,
      p_likes: 250,
      p_comments: 20,
      p_shares: 10,
    });
    assert.equal(snap2Dup.status, "duplicate_snapshot");

    // 7. Hit submission cap (15,000 views => ₹3,000 gross, capped at ₹2,000 = 200,000 => delta 80,000)
    const { data: snap3 } = await admin.rpc("record_view_snapshot_and_accrue", {
      p_submission_id: sub.id,
      p_idempotency_key: `s3_${sub.id}`,
      p_views: 15000,
      p_likes: 600,
      p_comments: 50,
      p_shares: 25,
    });
    assert.equal(snap3.delta_minor, 80000);
    assert.equal(snap3.total_accrued_minor, 200000);

    // 8. Release ₹1,500 (150,000) Pending -> Available; keep ₹500 in Pending
    const { data: rel } = await admin.rpc("release_user_pending_balance", {
      p_user_id: userId,
      p_currency: "INR",
      p_amount_minor: 150000,
      p_idempotency_key: `rel_${userId}`,
    });
    assert.equal(rel.released_minor, 150000);

    // 9. Request withdrawal ₹1,000 (100,000) & simulate fail -> revert -> request again -> settle
    const { data: wd1 } = await admin.rpc("request_withdrawal_lock", {
      p_user_id: userId,
      p_currency: "INR",
      p_amount_minor: 100000,
      p_rail: "upi",
      p_destination_masked: "tes***upi",
      p_idempotency_key: `wd1_${userId}`,
    });
    assert.equal(wd1.status, "locked");

    const { data: finFail } = await admin.rpc("finalize_withdrawal", {
      p_withdrawal_id: wd1.withdrawal_id,
      p_outcome: "failed",
      p_provider_ref: "sim_fail",
    });
    assert.equal(finFail.status, "failed");

    const { data: wd2 } = await admin.rpc("request_withdrawal_lock", {
      p_user_id: userId,
      p_currency: "INR",
      p_amount_minor: 100000,
      p_rail: "upi",
      p_destination_masked: "tes***upi",
      p_idempotency_key: `wd2_${userId}`,
    });
    const { data: finOk } = await admin.rpc("finalize_withdrawal", {
      p_withdrawal_id: wd2.withdrawal_id,
      p_outcome: "settled",
      p_provider_ref: "sim_utr_123",
    });
    assert.equal(finOk.status, "settled");

    // 10. Clawback remaining ₹500 in Pending + Refund unspent campaign pool
    const { data: claw } = await admin.rpc("clawback_submission_earnings", {
      p_submission_id: sub.id,
      p_reason: "Test clawback",
      p_idempotency_key: `claw_${sub.id}`,
    });
    assert.equal(claw.clawed_minor, 50000);

    const { data: refRes } = await admin.rpc("refund_unspent_campaign_pool", {
      p_campaign_id: campaignId,
      p_idempotency_key: `ref_${campaignId}`,
    });
    assert.equal(refRes.status, "completed_and_refunded");
    assert.equal(refRes.refunded_minor, 100000); // ₹2,500 funded - ₹2,000 accrued + ₹500 clawed back = ₹1,000 unspent!

    // 11. Global Double-Entry Invariant Check: SUM(debits) == SUM(credits)
    const { data: entries } = await admin.from("ledger_entries").select("direction, amount_minor");
    let debits = 0;
    let credits = 0;
    for (const e of entries) {
      if (e.direction === "debit") debits += Number(e.amount_minor);
      else credits += Number(e.amount_minor);
    }
    assert.equal(debits, credits, `Ledger unbalanced! debits=${debits} credits=${credits}`);

    console.log("ALL 11 ACID LEDGER & EDGE-CASE ASSERTIONS PASSED (debits == credits =", debits, ")");
  } finally {
    // Clean up all synthetic test rows so the live database stays spotless
    const { data: testWallets } = await admin
      .from("wallet_accounts")
      .select("id")
      .in("owner_id", [userId, orgId, campaignId].filter(Boolean));
    const walletIds = (testWallets ?? []).map((w) => w.id);
    if (walletIds.length > 0) {
      const { data: entriesToDel } = await admin
        .from("ledger_entries")
        .select("tx_id")
        .in("wallet_account_id", walletIds);
      const txIds = Array.from(new Set((entriesToDel ?? []).map((e) => e.tx_id)));
      if (txIds.length > 0) {
        const { data: allTxEntries } = await admin
          .from("ledger_entries")
          .select("id, wallet_account_id, direction, amount_minor")
          .in("tx_id", txIds);

        // Revert platform revenue wallet delta from test transaction
        const { data: platWallet } = await admin
          .from("wallet_accounts")
          .select("id, balance_minor")
          .eq("owner_type", "platform")
          .eq("owner_id", "00000000-0000-0000-0000-000000000001")
          .maybeSingle();

        if (platWallet) {
          const platDelta = (allTxEntries ?? [])
            .filter((e) => e.wallet_account_id === platWallet.id)
            .reduce((acc, e) => acc + (e.direction === "credit" ? Number(e.amount_minor) : -Number(e.amount_minor)), 0);
          if (platDelta !== 0) {
            await admin
              .from("wallet_accounts")
              .update({ balance_minor: Math.max(0, Number(platWallet.balance_minor) - platDelta) })
              .eq("id", platWallet.id);
          }
        }

        await admin.from("ledger_entries").delete().in("tx_id", txIds);
        await admin.from("ledger_transactions").delete().in("id", txIds);
      }
      await admin.from("wallet_accounts").delete().in("id", walletIds);
    }
    if (orgId) await admin.from("organizations").delete().eq("id", orgId);
    await admin.auth.admin.deleteUser(userId);
    console.log("Cleaned up synthetic test user & ledger records.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

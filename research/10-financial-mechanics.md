# Financial Architecture & Edge-Case Mechanics

## 1. Verified Promote.fun Behavior vs. Our Proposed Financial Engine

| Aspect | Verified Promote.fun (`EV-003`, `EV-011`, `EV-017`, `EV-023`) | Our Proposed Financial Engine |
|---|---|---|
| **Currency & Minor Units** | USD accounting (`$X.XX`); Solana USDC payouts (`EV-003`, `EV-017`, `EV-023`) | Multi-currency ready (`INR` in **paise** / `USD` in **cents** as `BIGINT` minor units — zero floating-point math) |
| **Brand Funding** | Pre-deposited non-refundable funds held by Promote Media, Inc. via sales call (`EV-016`, `EV-017`) | Self-serve Razorpay Route / Stripe checkout with cryptographic webhook verification & compliant PA escrow |
| **Ledger Model** | Balances shown (`Lifetime`, `Total`, `Reserved`, `Available`); internal ledger unverified (`EV-023`) | **Append-only double-entry ledger** (`ledger_transactions` + `ledger_entries` where `SUM(debits) == SUM(credits)` enforced in DB) |
| **Payout Release** | *"Earnings added to balance once a campaign ends"* (`EV-003`) | Configurable rolling release ($T+7$ days post-accrual) or campaign-end settlement |
| **Payout Caps** | Per-creator payout caps observed (`View cap info`, `EV-011`) | Explicit `min_views`, `max_payout_per_submission`, `max_payout_per_creator`, and `campaign_pool_minor` enforced atomically |
| **Creator Withdrawals** | Solana USDC (`Withdraw` disabled at `$0.00`, `EV-023`, `EV-029`) | **India-first UPI / IMPS / NEFT via RazorpayX** + global bank/USDC options, visible min threshold & fee preview |

---

## 2. Core Architectural Guarantees (Non-Negotiable Foundations)

1. **Server-Authoritative Double-Entry Accounting:** The frontend never mutates balances. Every state transition (`DEPOSIT`, `ACCRUAL`, `HOLD_RELEASE`, `WITHDRAW_LOCK`, `PAYOUT_SETTLE`, `PAYOUT_FAIL_REVERT`, `CLAWBACK`, `REFUND`) writes an immutable, balanced journal entry (`SUM(amount_signed) = 0` per transaction ID).
2. **PostgreSQL ACID + Consistent Lock Ordering:**
   - When accruing earnings for a submission, acquire row locks (`SELECT ... FOR UPDATE`) in a deterministic global order to prevent deadlocks:
     1. `campaigns` (or `campaign_budgets`) row
     2. `campaign_participations` row (for creator cap)
     3. `submissions` row (for submission cap)
     4. `wallet_accounts` rows (ordered by `account_id ASC`)
3. **Cumulative View Accrual Formula (Never Pay Raw Deltas Blindly):**
   $$\text{gross\_cumulative\_minor} = \left\lfloor \frac{\text{eligible\_views} \times \text{cpm\_minor}}{1000} \right\rfloor$$
   - Apply minimum threshold (`if eligible_views < min_views: gross_cumulative_minor = 0`).
   - Apply caps in strict sequence:
     1. `submission_capped = min(gross_cumulative_minor, max_payout_per_submission_minor)`
     2. `creator_remaining_cap = max_payout_per_creator_minor - creator_already_accrued_in_campaign`
     3. `campaign_remaining_pool = campaign_pool_minor - campaign_already_accrued`
     4. `target_accrual_delta = max(0, min(submission_capped - submission_already_accrued, creator_remaining_cap, campaign_remaining_pool))`
   - Store `unpaid_overflow_views` and `remainder_views` explicitly in snapshot audit fields so views are **never silently discarded** and **rounding never creates phantom money**.
4. **Idempotency & Replay Protection:**
   - Every view-accrual job, payment webhook (`x-razorpay-signature` / `stripe-signature`), and withdrawal dispatch carries a unique `idempotency_key` enforced via `UNIQUE` database constraints (`webhook_events(provider, event_id)` and `ledger_transactions(idempotency_key)`).

---

## 3. Financial Transaction Flows (Mermaid)

```mermaid
sequenceDiagram
    participant Brand
    participant Gateway as Payment Gateway (Razorpay/Stripe)
    participant API as Platform Backend (ACID TX)
    participant Ledger as Double-Entry Ledger (Postgres)
    participant Worker as View Sync Worker
    participant Payout as RazorpayX / Payout Rail

    Brand->>Gateway: Pay Campaign Budget + Platform Fee + GST
    Gateway-->>API: Signed Webhook (payment.captured)
    API->>Ledger: Verify HMAC + Idempotency Key -> Credit Campaign Escrow & Platform Revenue
    Worker->>API: Submit Verified View Snapshot
    API->>Ledger: Lock Campaign & Wallet -> Debit Campaign Escrow, Credit Creator Pending
    Note over API,Ledger: After Hold Window / Campaign End
    API->>Ledger: Debit Creator Pending, Credit Creator Available
    Creator->>API: Request Withdrawal (2FA + Idempotency Key)
    API->>Ledger: Debit Creator Available, Credit Withdrawal Clearing
    API->>Payout: Dispatch Payout (idempotent reference_id)
    Payout-->>API: Webhook (payout.processed / failed)
    API->>Ledger: Settle Clearing -> External Cash Out (or Revert to Available on Fail)
```

---

## 4. Mandatory Resolution of All 17 Financial Edge Cases

| # | Financial Edge Case | Proposed System Behavior |
|---|---|---|
| **1** | **Multiple submissions earning simultaneously from same campaign** | Serialize budget deductions via `SELECT ... FOR UPDATE` on `campaign_budgets` row in deterministic lock order (`campaign` → `participation` → `submission` → `wallets`). No lost updates or negative pool possible. |
| **2** | **Campaign runs out of funds while views keep growing** | Delta capped at `campaign_remaining_pool`. Once `remaining_pool == 0`, campaign transitions to `BUDGET_EXHAUSTED`, unpaid views are logged as `post_exhaustion_views`, and creators receive immediate notification. |
| **3** | **Same view snapshot processed multiple times** | `view_snapshots` uses `idempotency_key = hash(submission_id + snapshot_bucket)`. Even if retried, cumulative math computes `delta = target - already_accrued = 0`, producing zero duplicate ledger entries. |
| **4** | **Payment webhooks arrive > 1 time** | Insert `(provider, provider_event_id)` into `webhook_events` with `UNIQUE` constraint inside the same DB transaction. Duplicate deliveries return `200 OK` immediately as no-op. |
| **5** | **Payment webhooks arrive out of order** (e.g., `captured` before `authorized`, or `refunded` before `settled`) | Enforce monotonic state machine transitions (`ORDER_STATUS_RANK`) and store out-of-order events in `webhook_events` without regressing terminal states; reconcile via provider fetch API if sequence gap detected. |
| **6** | **Two withdrawal requests submitted simultaneously** | Lock creator `wallet_account` row (`FOR UPDATE`), verify `available_balance >= amount`, deduct `Available` → `Withdrawal_Clearing` atomically, and enforce client-supplied `idempotency_key` + unique constraint on active pending withdrawal if single-flight desired. |
| **7** | **Creator earnings exceed campaign funds** | Impossible at DB level: `CHECK (remaining_pool_minor >= 0)` constraint + `min(delta, campaign_remaining_pool)` inside locked transaction guarantees zero overdraw. |
| **8** | **Creator earnings exceed submission or creator caps** | Apply `min()` against both `max_payout_per_submission_minor` and `max_payout_per_creator_minor` before touching `campaign_budgets`. Remaining views logged as `capped_views`. |
| **9** | **Views decrease after rewards were calculated** (platform bot purge / correction) | Because formula is cumulative, if `gross_cumulative < already_accrued` while funds are still in `Pending`/`Reserved`, post a `NEGATIVE_VIEW_ADJUSTMENT` ledger entry returning the difference to `campaign_budgets`. If funds were already `Available`/withdrawn beyond threshold, flag for Admin review rather than silently zeroing wallet. |
| **10** | **Previously approved submission flagged for fraud** | Immediately freeze unwithdrawn submission earnings (`Pending`/`Available` → `Frozen_Dispute`). If confirmed by Admin, execute `CLAWBACK` ledger transaction returning funds to campaign escrow (or brand credit) and log audit entry. |
| **11** | **Campaign cancelled while earnings are pending** | Valid views already accrued prior to cancellation timestamp remain owed to creators and proceed through normal hold/fraud verification; only *unspent* escrow after settlement is refundable/creditable. |
| **12** | **Payout provider accepts payout while platform times out** | Always send deterministic `reference_id = withdrawal_id` to RazorpayX/provider. Keep withdrawal in `PROCESSING_UNKNOWN` (never auto-refund to `Available` on timeout!); run reconciliation poller against provider status API + webhook to finalize `SETTLED` or `FAILED`. |
| **13** | **Brand requests refund after some funds were earned** | Refunds only apply to `uncommitted_remaining_pool` *after* campaign closes and all pending hold windows settle, ensuring creator-earned liabilities are 100% protected. |
| **14** | **Creator crosses minimum view threshold across multiple syncs** | Sync 1 (3,000 views < 5,000 min) records `accrued = 0`. Sync 2 (6,200 views ≥ 5,000 min) computes cumulative on **all 6,200 eligible views** (`floor(6200 * cpm / 1000)`), paying full qualified views once threshold is crossed. |
| **15** | **Fractional rewards from CPM calculations** | `floor()` in integer minor units (paise/cents) ensures the platform never overpays fractional cents. Because cumulative calculation uses total `eligible_views` (not incremental view slices), fractional remainders naturally accumulate across syncs (e.g., 400 views + 400 views = 800 views → paid on next milestone without permanent loss). |
| **16** | **Campaign reward rate (CPM) changed after participation** | Rate reductions are blocked on active campaigns with existing submissions (or apply only to newly created campaign version/tier); rate increases apply cleanly via epoch/versioned `rate_effective_from` or prospective snapshot baseline so historical accruals are never distorted. |
| **17** | **Daily reconciliation identifies mismatch between gateway and ledger** | Automated nightly reconciliation job compares `gateway_settled_net` vs `ledger_escrow_deposits` and `payout_provider_settled` vs `ledger_withdrawals_settled`. Any discrepancy triggers P1 operational alert, pauses automated payouts above threshold until resolved, and requires dual-control Admin ledger adjustment with reference ID. |

# Conceptual Data Model & Entity-Relationship Design

> Conceptual schema for our independent platform (no SQL migrations generated during research phase). Monetary amounts are modeled exclusively in integer minor units (`*_minor BIGINT`, e.g., paise/cents).

## 1. Conceptual ER Diagram (Mermaid)

```mermaid
erDiagram
    USERS ||--o| CREATOR_PROFILES : "has"
    USERS ||--o{ ORG_MEMBERS : "belongs to"
    ORGANIZATIONS ||--o{ ORG_MEMBERS : "employs"
    ORGANIZATIONS ||--o{ CAMPAIGNS : "sponsors"
    USERS ||--o{ SOCIAL_ACCOUNTS : "owns"
    SOCIAL_ACCOUNTS ||--o{ SOCIAL_VERIFICATIONS : "verifies"

    CAMPAIGNS ||--o| CAMPAIGN_BUDGETS : "escrows"
    CAMPAIGNS ||--o{ CAMPAIGN_ASSETS : "provides"
    CAMPAIGNS ||--o{ CAMPAIGN_PARTICIPATIONS : "enrolls"
    USERS ||--o{ CAMPAIGN_PARTICIPATIONS : "joins"

    CAMPAIGN_PARTICIPATIONS ||--o{ CONTENT_SUBMISSIONS : "submits"
    SOCIAL_ACCOUNTS ||--o{ CONTENT_SUBMISSIONS : "publishes"
    CONTENT_SUBMISSIONS ||--o{ SUBMISSION_REVIEWS : "moderated via"
    CONTENT_SUBMISSIONS ||--o{ VIEW_SNAPSHOTS : "tracks"
    CONTENT_SUBMISSIONS ||--o{ FRAUD_FLAGS : "evaluated by"

    USERS ||--o{ WALLET_ACCOUNTS : "holds"
    ORGANIZATIONS ||--o{ WALLET_ACCOUNTS : "funds"
    LEDGER_TRANSACTIONS ||--|{ LEDGER_ENTRIES : "balances"
    WALLET_ACCOUNTS ||--o{ LEDGER_ENTRIES : "records"

    ORGANIZATIONS ||--o{ PAYMENT_ORDERS : "pays"
    PAYMENT_ORDERS ||--o{ PAYMENT_WEBHOOKS : "confirms"
    USERS ||--o{ WITHDRAWAL_REQUESTS : "requests"
    WITHDRAWAL_REQUESTS ||--o| PAYOUT_RECORDS : "dispatches"
    CAMPAIGNS ||--o{ REFUNDS : "returns unspent"
```

---

## 2. Core Entities Specification

| Entity | Purpose | Important Attributes | Ownership & RLS Access | Lifecycle & Financial Significance |
|---|---|---|---|---|
| `users` | Core identity linked to Auth provider | `id`, `email`, `username`, `role_flags`, `kyc_status`, `deleted_at`, `ban_hash` | Self read/update non-privileged fields; Admin full read | Active → Soft-deleted (7d) → Anonymized (3yr compliance retention) |
| `creator_profiles` | Public portfolio, privacy & preferences | `user_id`, `avatar_url`, `cover_url`, `bio`, `telegram_handle`, `is_private_profile`, `notification_mode`, `reputation_score` | Public read unless `is_private_profile = true`; owner write | Tracks `Private Profile` anonymization (`J***n`) |
| `organizations` & `org_members` | Brand workspaces & team RBAC | `id`, `name`, `gstin`, `billing_address`, `kyb_status`; member `role` (`OWNER`, `MANAGER`, `REVIEWER`, `FINANCE`) | Org members scoped by `org_id` + role; Admin read | Enables multi-user brand management & GST billing |
| `social_accounts` & `social_verifications` | Creator's linked social channels | `id`, `user_id`, `platform`, `platform_account_id` (unique immutable), `handle`, `followers_count`, `approval_rate`, `status`, `encrypted_oauth_ref` | Owner read/manage; Brand reviewers see public channel stats; Admin full | `Unverified` → `Verified` → `ReauthRequired` / `Suspended`. Prevents duplicate/impersonated handles |
| `campaigns` | Campaign brief, eligibility & reward rules | `id`, `org_id`, `slug`, `title`, `status`, `visibility`, `reward_model`, `cpm_minor`, `fixed_minor`, `min_views`, `max_per_submission_minor`, `max_per_creator_minor`, `platforms[]`, `niches[]`, `geo_tiers[]`, `min_followers`, `start_at`, `end_at` | Public read for `Active`/`Ended` (`Public`); Org members edit drafts; Admin approves | `Draft` → `PendingFunding` → `PendingApproval` → `Scheduled`/`Active` → `Paused`/`BudgetExhausted`/`Ended` → `Settling` → `Completed` |
| `campaign_budgets` | Isolated lockable escrow pool row | `campaign_id`, `currency`, `funded_pool_minor`, `accrued_minor`, `platform_fee_minor`, `remaining_pool_minor` (`CHECK >= 0`) | Server-only write inside ACID TX; Org & Admin read | **Financially critical:** Lock target (`FOR UPDATE`) preventing concurrent budget overdraw |
| `campaign_assets` | Brand packs, guidelines & drive links | `id`, `campaign_id`, `asset_type`, `storage_key_or_url`, `is_gated_pre_join` | Public or joined-participants only per `is_gated_pre_join` | Stored on R2 (zero egress) or external Drive links |
| `campaign_participations` | Creator enrollment & per-creator cap tracking | `id`, `campaign_id`, `user_id`, `status` (`PENDING`, `APPROVED`, `DENIED`), `accrued_total_minor`, `joined_at` | Creator & Campaign Org read; Org/Admin moderate | **Financially critical:** Tracks per-creator payout cap inside campaign |
| `content_submissions` | Submitted video/post linked to page & campaign | `id`, `participation_id`, `campaign_id`, `social_account_id`, `platform`, `canonical_post_url` (unique per campaign), `platform_post_id`, `status`, `accrued_minor`, `last_synced_at`, `next_sync_at` | Creator & Campaign Org read; Admin read/override | `Draft` → `PendingReview` → `Approved`/`Denied` → `Tracking` → `Flagged` → `Completed`/`ClawedBack` |
| `submission_reviews` | Structured moderation decisions & appeals | `id`, `submission_id`, `reviewer_id`, `decision`, `reason_code`, `notes`, `created_at` | Creator sees decision + reason; Org & Admin full | Append-only moderation & appeal trail |
| `view_snapshots` | Immutable time-series metric captures | `id`, `submission_id`, `idempotency_key` (unique), `views`, `likes`, `comments`, `shares`, `eligible_views`, `capped_views`, `captured_at` | Creator & Campaign Org read; server-only insert | **Financially critical:** Drives cumulative earnings delta & fraud velocity audit |
| `wallet_accounts` | Segregated currency/state ledger accounts | `id`, `owner_type` (`USER`/`ORG`/`PLATFORM`/`EXTERNAL`), `owner_id`, `currency`, `account_bucket` (`PENDING`, `RESERVED`, `AVAILABLE`, `WITHDRAWAL_CLEARING`, `ESCROW`), `balance_minor` | Owner read; **Server-only ACID writes** (never client-mutable) | Balances computed/cached strictly inside `ledger_transactions` |
| `ledger_transactions` & `ledger_entries` | Append-only double-entry accounting journal | Tx: `id`, `idempotency_key` (unique), `tx_type`, `reference_type`, `reference_id`, `created_at`. Entry: `tx_id`, `wallet_account_id`, `direction` (`DEBIT`/`CREDIT`), `amount_minor` (`> 0`) | Owner reads own statements; Admin & Recon read all; **Append-only (no UPDATE/DELETE)** | Enforces `SUM(debits) == SUM(credits)` per `tx_id`; core source of financial truth |
| `payment_orders` & `payment_webhooks` | Brand gateway checkout & replay-safe webhooks | Order: `id`, `org_id`, `campaign_id`, `provider`, `amount_minor`, `fee_minor`, `tax_minor`, `status`. Webhook: `(provider, event_id)` unique | Org & Admin read; webhook service write | Prevents double-crediting on duplicate or out-of-order webhooks |
| `withdrawal_requests` & `payout_records` | Creator payout requests & rail settlement | Request: `id`, `user_id`, `amount_minor`, `fee_minor`, `tds_minor`, `rail`, `destination_masked`, `status`, `idempotency_key`. Payout: `provider_ref`, `utr_or_tx_hash`, `settled_at` | Creator read own; Admin approve/reconcile | Links wallet lock to external RazorpayX / USDC settlement |
| `fraud_flags` & `audit_logs` | Risk signals, human decisions, system audit | Flag: `id`, `entity_type`, `entity_id`, `score`, `reason_codes[]`, `status`, `resolved_by`. Audit: `actor_id`, `action`, `diff_json`, `ip_hash`, `created_at` | Admin-only read/write (append-only `audit_logs`) | Guarantees explainable moderation & compliance traceability |

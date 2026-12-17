# Fraud Prevention & Marketplace Trust Architecture

## 1. Visible Trust Mechanisms in Promote.fun
- **Terms & Automated Screening (`EV-017`):** ToS Sec. 7–8 state Promote uses automated and manual review to reject inorganic/bot views, restricted regions, and rule violations, with a 24-hour removal SLA.
- **Payable vs. Total Views (`EV-011`):** Campaign detail pages separate total observed views from `payable` views (reflecting creator caps and filtering).
- **Ban-Evasion Retention (`EV-018`):** Privacy Policy retains hashed device/account identifiers for 3 years post-deletion to block repeat abusers.
- **Weakness Observed (`EV-022`):** `Connected Accounts` currently accepts editable `@username`/URL inputs without visible OAuth or bio-token enforcement during Step 2, creating impersonation/multi-claim risk.

---

## 2. Threat Matrix & Defensive Architecture for Our Platform

| Risk Vector | Attack Pattern | Proposed Defense (Preventive + Detective) |
|---|---|---|
| **Account Impersonation** | User enters someone else's viral `@username` | Mandatory **OAuth immutable `platform_account_id`** binding (`1 platform_account_id -> 1 active user_id`), or signed bio-verification token checked via official API before approval. |
| **Duplicate / Reused Clips** | Same URL submitted twice or re-uploaded across campaigns | Unique normalized canonical URL constraint `(campaign_id, canonical_post_id)` + optional perceptual video/audio hash check at review. |
| **Purchased / Bot Views** | Sudden vertical view spikes with flat likes/comments/retention | **Time-series velocity + engagement-ratio anomaly scoring** (comparing snapshot deltas against niche baselines) routed to **Human Review Queue** — *never auto-ban solely on low engagement ratio* (organic viral shorts often have skewed ratios). |
| **Deleted / Private Post Post-Payout** | Creator deletes/privates video right after accruing earnings | Automated status check during sync (`status = UNAVAILABLE/PRIVATE`); trigger configurable holding period ($T+7$ days) before `Pending` → `Available` release; pause release if post vanishes during hold. |
| **Multi-Account / Cap Evasion** | One clipper creates 5 accounts to bypass `max_payout_per_creator` | Device fingerprint risk signals, shared payout UPI/bank/wallet uniqueness checks, and cross-account social ID deduplication. |
| **Self-Referral Abuse** | Fake accounts farming signup/referral bonuses | Referrals only credit on **verified settled earnings** (revenue-share %, never flat signup payouts) + shared payout/device block. |
| **Brand Funding / Chargeback Fraud** | Stolen card funds campaign, creators earn, chargeback hits | Hold campaign launch on high-risk card signals, favor UPI/bank/verified Razorpay corporate accounts for large pools, and maintain reserve buffer. |
| **Misleading / Brand-Unsafe Content** | Creator inserts offensive or non-compliant claims | Pre-submission disclosure checklist (`#ad` / paid partnership), Brand moderation inbox with reason codes, and 24-hour takedown SLA enforcement. |

---

## 3. Explainable Risk-Scoring & Human-in-the-Loop Workflow

1. **Non-Punitive Signal Collection:** Risk engine assigns a `0–100` score with explicit `reason_codes` (e.g., `VIEW_VELOCITY_4SD`, `LOW_ENGAGEMENT_OUTLIER`, `PAYOUT_DESTINATION_SHARED`, `POST_UNAVAILABLE_IN_HOLD`).
2. **Tiered Actions:**
   - **Low Risk (`0–39`):** Normal auto-release after holding window.
   - **Medium Risk (`40–69`):** Extend hold window + surface in Admin Moderation Queue without blocking creator's unrelated campaigns.
   - **High Risk (`70–100`):** Lock specific submission/payout into `Reserved` (`Held_Under_Review`), notify creator with neutral status (`"Under verification review"`), require human Admin sign-off (`Cleared` or `Confirmed Abuse`).
3. **Appeal & Audit Trail:** Every manual moderation or clawback records `actor_id`, `evidence_snapshot_ids`, `reason_code`, and `notes` in immutable `audit_logs`.

# Deliverable 11: Preliminary Product Requirements Document (PRD)

## 1. Product Vision & Problem Statement
- **Vision:** Build the most transparent, financially trustworthy performance-creator marketplace—starting with short-form video clipping and expanding into India-first (INR/UPI/GST) and B2B (LinkedIn) creator distribution.
- **Problem Statement:** Promote.fun proves strong creator supply (`151k+` users) for CPM short-form distribution, but suffers from a non-self-serve brand bottleneck (manual Cal.com sales calls), fragile `@username`-only social linking, opaque pre-join rules/payout timelines, missing attribution, and crypto-only payouts that exclude mainstream Indian brands and creators.

---

## 2. Target Audience & Personas
1. **Rohan (Multi-Page Short-Form Clipper):** Runs 4–10 Instagram/YouTube/TikTok theme pages; needs fast discovery, clear eligibility rules before joining, instant view-sync visibility, and reliable **UPI/bank** payouts.
2. **Ananya (D2C / Consumer App Growth Lead):** Wants scalable UGC/clipping reach without negotiating 50 micro-contracts; needs a self-serve campaign wizard, GST invoices, brand-safety moderation, and cost-per-view/click ROI tracking.
3. **Vikram (B2B SaaS Founder — Phase 2):** Wants LinkedIn/X creator distribution with pre-publish draft review and UTM conversion attribution.
4. **Ops & Risk Admin:** Needs rapid fraud triage, payout reconciliation, and complete ledger auditability.

---

## 3. Business Model
- **Campaign Funding:** Brands fund `Campaign Reward Pool + Platform Service Fee (e.g., 10%–15%) + Applicable GST` upfront into compliant escrow (`Razorpay Route` / `Stripe`).
- **Creator Payouts:** Creators receive **100% of the displayed CPM/Fixed rate** (no surprise hidden deductions from earned CPM; optional explicit withdrawal rail fee if applicable, disclosed upfront).

---

## 4. User Roles & Permission Matrix

| Capability | Visitor | Creator | Brand (`Reviewer`) | Brand (`Owner`/`Finance`) | Admin |
|---|---|---|---|---|---|
| Browse public `/` & `/campaigns/:slug` overview | Yes | Yes | Yes | Yes | Yes |
| Link social accounts & submit clips | No | Yes | No | No | Read |
| View own wallet & request withdrawal | No | Yes | No | No | Approve / Reconcile |
| Create/edit/fund campaigns & view invoices | No | No | Read | Yes | Approve / Override |
| Approve/reject campaign submissions | No | No | Yes | Yes | Override / Dispute |
| View fraud scores, clawbacks, ledger recon | No | No | No | No | Yes |

---

## 5. Quantified Non-Functional & Compliance Requirements
- **Performance:** Public SSR/RSC pages LCP `< 2.0s` (p75); authenticated dashboard API reads `< 250ms` (p95).
- **Availability:** `99.9%` uptime for web & webhook ingestion; zero data loss on financial webhooks (`200` ACK only after durable DB commit).
- **Financial Integrity:** `0` negative escrow balances (`CHECK >= 0`), `0` unbalanced ledger transactions (`SUM(debit) == SUM(credit)`), `100%` idempotent webhook and withdrawal handling, all monetary amounts stored in `BIGINT` minor units.
- **Security:** TLS 1.3, HSTS, OAuth tokens encrypted at rest (`AES-256-GCM`), RBAC enforced server-side + PostgreSQL RLS, 2FA/Passkey required or recommended prior to high-value payouts, rate-limited auth & submission endpoints.
- **Accessibility:** WCAG 2.1 AA contrast (`>= 4.5:1` body text), full keyboard navigation, `prefers-reduced-motion` compliance, screen-reader labels on all icon buttons.

---

## 6. P0 Acceptance Criteria (Testable Contracts)

| Feature ID | Acceptance Criteria (Given / When / Then) |
|---|---|
| `AUTH-001`, `AUTH-003` | **Given** a new user registers via Email or Google OAuth, **when** they complete onboarding, **then** they choose `Creator` or `Brand` workspace, receive a verified session, and cannot access Brand routes as a Creator. |
| `CREATOR-002` | **Given** an authenticated creator, **when** they load Home, **then** they see `Available`, `Pending`, `Lifetime` balances, a 7d/30d views & earnings chart, top-earning clips, and pending release countdowns. |
| `CREATOR-003`, `CREATOR-004` | **Given** a creator links YouTube/Instagram/TikTok via OAuth, **when** callback succeeds, **then** the immutable `platform_account_id` is stored uniquely (blocking duplicate claims across users) and displays synced followers. |
| `CAMPAIGN-001`–`004` | **Given** a logged-out user opens `/campaigns`, **when** rendered, **then** they see a graceful Login prompt (not an abrupt OAuth redirect). **Given** any user opens `/campaigns/:slug`, **then** `Min Views`, `Min Followers`, `Geo`, `Per-Creator Cap`, and `Remaining Budget` are visible *before* joining. |
| `SUBMISSION-001` | **Given** a joined creator pastes a post URL, **when** submitted, **then** the backend verifies platform domain match, connected account ownership, and campaign-level URL uniqueness before creating a `PendingReview` record. |
| `TRACKING-001`, `002` | **Given** an `Approved` submission, **when** the sync worker runs, **then** an immutable `view_snapshots` row is stored with timestamp and metrics, retrying idempotently on `429`/`5xx` without duplicate ledger rows. |
| `WALLET-001`–`003` | **Given** `eligible_views` increases from `4,000` to `6,000` on a campaign with `min_views=5,000`, **when** accrued inside an ACID transaction locking `campaign_budgets`, **then** cumulative earnings (`floor(6000 * cpm / 1000)`) are credited to `Pending` without exceeding caps or remaining pool. |
| `PAYMENT-001`, `BRAND-001`–`003` | **Given** a Brand completes the Campaign Wizard and pays via Razorpay/Stripe, **when** the signed webhook arrives (even twice), **then** escrow is funded exactly once, brand receives a GST invoice, and submissions appear in the Brand Moderation Inbox. |
| `PAYMENT-002`, `ADMIN-001`–`002` | **Given** a creator has `Available >= min_withdrawal` and verified KYC/UPI, **when** requesting withdrawal, **then** funds move atomically to `Withdrawal_Clearing`, pass Admin/automated checks, and settle via RazorpayX (or revert cleanly to `Available` if rail fails). |
| `FRAUD-001`, `FRAUD-003` | **Given** a duplicate URL is submitted or a clip vanishes during the $T+7$ hold window, **when** detected, **then** duplicate submission is rejected immediately and vanished/anomalous clips pause release into `Reserved` for Admin review. |

---

## 7. Out-of-Scope for Initial Launch (Deferred to Milestone 6)
- Native iOS/Android mobile apps (responsive web first)
- Automated X (Twitter) CPM view tracking (prohibitive `$42k/mo` Enterprise API cost)
- Hosting/transcoding creator video files on-platform
- Automated AI video editing inside the browser

## 8. Success Metrics & Key Risks
- **North-Star Metrics:** Monthly Verified Payable Views; Brand Campaign Repeat Rate (`>= 40%`); Creator Time-to-First-Payout (`<= 14 days`); Ledger Reconciliation Variance (`0.00`).
- **Top Risks:** Meta/TikTok/LinkedIn App Review delays; RBI Payment Aggregator compliance structuring for India escrow; view-bot arms race.

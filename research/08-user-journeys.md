# Deliverable 6: Complete User Journeys

> **Classification Note:** Creator journeys marked `[Observed]` reflect directly inspected `promote.fun` screens (`EV-001`–`EV-027`); steps marked `[Unverified/Proposed]` cover post-join submission/withdrawal mechanics blocked by read-only constraints (`EV-028`, `EV-029`). All **Brand** and **Administrator** workflows are `[Proposed]` for our platform because Promote.fun's brand/admin UIs are inaccessible/non-self-serve (`EV-016`).

---

## 1. Creator User Journeys

### Critical Creator End-to-End Flow (Mermaid)

```mermaid
flowchart LR
    A["1. Register / Login (Email, Google, Passkey)"] --> B["2. Onboarding Tutorial & Profile Setup"]
    B --> C["3. Link Social Page(s) (OAuth / Bio Verification)"]
    C --> D["4. Browse Marketplace & Filter Campaigns"]
    D --> E["5. Inspect Overview, Rules, Caps & Join"]
    E --> F["6. Download Assets & Publish Clip"]
    F --> G["7. Submit Video URL + Select Page"]
    G --> H{"8. Brand / Fraud Review"}
    H -- "Denied" --> I["9a. View Rejection Reason / Appeal"]
    H -- "Approved" --> J["9b. Background View Sync Snapshots"]
    J --> K["10. Cumulative CPM Accrual (Pending)"]
    K --> L["11. Holding Period / Campaign End -> Available"]
    L --> M["12. Request Withdrawal (UPI / Bank / USDC)"]
```

| # | Journey Stage | Promote.fun Status | Step-by-Step Flow (Observed + Proposed Improvements) |
|---|---|---|---|
| 1 | **Registration** | `[Observed]` (`EV-004`) | Visitor clicks `Register` → enters Username (`a-z, 0-9, -, _`), Email, Password + ToS checkbox, OR clicks `Sign up with Google`. *Proposed:* Add explicit Creator/Brand selection & email OTP check. |
| 2 | **Onboarding** | `[Observed]` (`EV-003`, `EV-019`) | User sees 6-slide tutorial (`?`) and top profile-cover banner + `"Connect an account to get started"` card on Home. *Proposed:* Guided checklist (Verify Social → Add Payout Method → Pick First Campaign). |
| 3 | **Social Account Verification** | `[Observed]` (`EV-022`) / `[Proposed Upgrade]` | On Promote.fun: open `Connected Accounts` → pick platform → enter `@username`/URL (no OAuth). *Proposed:* Official OAuth flow capturing immutable `platform_user_id` (YouTube/IG/TikTok/LinkedIn) + bio-code fallback. |
| 4 | **Campaign Discovery** | `[Observed]` (`EV-010`) | Open `/campaigns` → search, sort (`Highest CPM`, `Highest Budget`), filter by platform & niche label. *Proposed:* Add remaining budget, min-view floor, and eligibility-match filter. |
| 5 | **Campaign Participation** | `[Observed]` (`EV-011`, `EV-012`) | Open `/campaigns/:slug` → inspect Overview, Budget, Rate, Caps → click `Join Campaign` → unlocks `Rules` & `.zip`/`.pdf` assets; status tracked on `/my-campaigns` (`Pending`/`Approved`/`Denied`). |
| 6 | **Content Creation** | `[Observed Rules]` (`EV-011`, `EV-012`) | Creator downloads provided footage/guidelines, edits clip meeting aspect/logo/caption/tag/link-in-bio rules, and posts publicly on verified social page. |
| 7 | **Content Submission** | `[Unverified]` (`EV-028`) / `[Proposed]` | Inside joined campaign, select connected social page, paste published post URL, confirm disclosures/checklist, and submit. System validates URL format, account ownership, and duplicate URLs. |
| 8 | **Submission Approval** | `[Observed Statuses]` (`EV-011`, `EV-021`) | Submission enters `Pending`; brand/admin moderator reviews against brief and moves to `Approved` or `Denied` (with reason code & appeal option in our platform). |
| 9 | **View Tracking** | `[Observed]` (`EV-011`, `EV-017`) / `[Proposed]` | Background worker polls platform APIs on adaptive schedule, stores immutable `view_snapshots` (`views`, `likes`, `comments`, `shares`), and displays `Last synced` timestamp. |
| 10 | **Earnings Accrual** | `[Observed]` (`EV-011`, `EV-019`) / `[Proposed]` | Eligible views above minimum threshold accrue `Pending Earnings` at campaign CPM up to per-submission/per-creator caps and remaining campaign budget. |
| 11 | **Earnings Release** | `[Documented]` (`EV-003`) / `[Proposed]` | On Promote.fun: funds move to withdrawable balance when campaign ends. *Proposed:* Configurable rolling release (e.g., $T+7$ days post-accrual or campaign end) moving `Pending` → `Available`. |
| 12 | **Withdrawal** | `[Observed UI]` (`EV-023`) / `[Unverified Modal]` (`EV-029`) | Open `/wallet` → click `Withdraw` → choose payout rail (INR UPI/IMPS via RazorpayX or Solana USDC), enter amount ≥ minimum, complete KYC/2FA if required, track `Pending` → `Settled`. |

---

## 2. Brand / Advertiser User Journeys (`[Proposed]` — Replaces Cal.com Manual Intake `EV-016`)

### Brand Campaign Lifecycle & Submission Moderation Flow (Mermaid)

```mermaid
flowchart LR
    B1["1. Register & Verify Brand Org"] --> B2["2. Complete KYC / GST Billing Profile"]
    B2 --> B3["3. Launch Campaign Wizard (Brief, Assets, Platforms)"]
    B3 --> B4["4. Configure CPM / Hybrid Budget & Caps"]
    B4 --> B5["5. Fund Escrow + Platform Fee (Razorpay/Stripe/USDC)"]
    B5 --> B6{"6. Admin Brand-Safety Check"}
    B6 -- "Approved" --> B7["7. Campaign Goes Live -> Creators Join"]
    B7 --> B8["8. Review & Moderate Clip Submissions"]
    B8 --> B9["9. Monitor Live Spend, eCPM, Views & Attribution"]
    B9 --> B10["10. Campaign Completes / Budget Exhausted"]
    B10 --> B11["11. Unused Escrow Refund / Credit & Reconciliation"]
    B11 --> B12["12. Download GST Invoice & ROI CSV Report"]
```

| # | Journey Stage | Proposed Platform Flow |
|---|---|---|
| 1 | **Registration** | Sign up as Brand, verify work email, create workspace. |
| 2 | **Organization Setup** | Add company name, logo, billing address, GSTIN/Tax ID, invite team (`Manager`, `Reviewer`, `Finance`). |
| 3 | **Campaign Creation** | Start Campaign Wizard: objective, niche labels, target geo/languages, platforms, creative brief, required tags/disclosures, upload assets to R2 or link Google Drive. |
| 4 | **Campaign Configuration** | Set reward model (CPM / Fixed / Hybrid), total budget, min view threshold, per-submission cap, per-creator cap, start/end dates, visibility (Public vs. Invite-only), optional pre-publish draft approval. |
| 5 | **Campaign Funding** | Checkout displays `Campaign Pool + Platform Fee + Applicable GST` → pay via Razorpay / UPI / Bank Transfer / Stripe → webhook confirms escrow funding atomically. |
| 6 | **Campaign Publication** | Automated policy scan + quick Admin brand-safety approval → transitions `Pending Approval` → `Scheduled` / `Active`. |
| 7 | **Creator Participation** | Creators apply/join; auto-approve eligible pages or let Brand approve applicants for curated campaigns. |
| 8 | **Submission Review** | Brand opens Moderation Inbox → previews clip/captions → clicks `Approve`, `Request Revision`, or `Reject` (selecting standardized reason code). |
| 9 | **Campaign Monitoring** | Real-time dashboard tracks spend, remaining escrow, verified views, eCPM, approval rate, top creators, UTM clicks/conversions; Brand can `Pause`, `Top Up Budget`, or `Extend End Date`. |
| 10 | **Campaign Completion** | Campaign ends on `end_date` or `budget_exhausted`; active submissions settle through final hold window. |
| 11 | **Financial Reconciliation** | Escrow ledger closes; unspent creator pool (after final hold settlement) becomes refundable or reusable as campaign credit per brand policy. |
| 12 | **Reporting** | Export per-creator performance CSV/PDF and download GST-compliant tax invoices. |

---

## 3. Administrator User Journeys (`[Proposed]` Operational Console)

| # | Journey Stage | Proposed Operational Flow |
|---|---|---|
| 1 | **User Verification** | Review creator KYC/PAN/bank verification docs and brand KYB/GST documents before unlocking high-tier payouts or campaigns. |
| 2 | **Campaign Moderation** | Inspect newly funded campaigns for prohibited content, misleading claims, or impossible rules before transitioning to `Active`. |
| 3 | **Submission Moderation** | Handle escalated brand-creator disputes, 24h takedown SLA violations, and platform policy flags. |
| 4 | **Fraud Review** | Triage `fraud_flags` queue (view-velocity spikes, bot engagement ratios, suspected duplicate/stolen clips) with full snapshot history and explainable reason codes. |
| 5 | **Financial Monitoring** | Watch real-time escrow liability vs. gateway settlement balances, failed webhooks, and ledger invariant alerts (`SUM(debits) == SUM(credits)`). |
| 6 | **Withdrawal Approval** | Review queued high-value or flagged withdrawal requests; approve/hold/reject with audit reason before dispatching via RazorpayX / payout rail. |
| 7 | **Payout Reconciliation** | Match payout provider webhooks/UTR numbers against ledger `SETTLED` / `FAILED` states; resolve timeouts idempotently. |
| 8 | **Dispute Resolution** | Adjudicate creator appeals on rejected clips or clawed-back views; record immutable resolution notes and ledger adjustments. |
| 9 | **Audit History** | Query append-only `audit_logs` by actor, entity, timestamp, and before/after state for every financial or moderation action. |
| 10 | **Platform Configuration** | Manage global platform fee %, withdrawal minimums, default holding periods, supported platforms, and rate-limit presets. |

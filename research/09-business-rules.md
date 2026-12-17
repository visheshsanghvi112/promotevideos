# Deliverable 7: Business Rules and State Machines

## 1. Formal Business Rules Register

| Rule ID | Module | Trigger | Preconditions | Expected Behavior | Exceptions | Evidence | Verification Status |
|---|---|---|---|---|---|---|---|
| `BR-001` | User Eligibility | Account registration | Age ≥ 13 (13–17 requires parental consent per ToS) | Allow registration with unique username (`[a-zA-Z0-9_-]+`) and ToS acceptance | Banned/hashed-identifier reuse blocked (`EV-018`) | `EV-004`, `EV-017` | Documented / Observed |
| `BR-002` | Account Deletion | User requests deletion | Authenticated session | Enter 7-day grace window; delete profile/social links/saved wallets after 7d; retain anonymized payout & hashed ban records 3 years | Active pending dispute / on-chain TX cannot be erased | `EV-018`, `EV-025` | Documented / Observed |
| `BR-003` | Social Verification | Connect social page | User authenticated | Promote.fun accepts platform + `@username`/URL; **Proposed:** Require OAuth immutable `platform_account_id` or cryptographic bio-token before submission | Platform rate limit or missing professional IG account | `EV-022` | Observed (Partial) / Proposed |
| `BR-004` | Campaign Access | Visit `/campaigns` | Unauthenticated user | Promote.fun redirects to Google OAuth; **Proposed:** Open login modal instead of forcing OAuth | Valid session proceeds | `EV-009` | Observed / Proposed |
| `BR-005` | Campaign Rules Visibility | Open `/campaigns/:slug` `Rules` tab | Creator not yet joined | Promote.fun blurs/locks `Rules`; **Proposed:** Show eligibility & caps upfront, lock only private brand asset downloads | Joined creator sees all | `EV-012` | Observed / Proposed |
| `BR-006` | Campaign Participation | Click `Join Campaign` | Authenticated creator | Creates campaign membership (`Pending` or `Approved`); unlocked campaign assets & submission entry | `Denied` membership or ended/paused campaign | `EV-012`, `EV-021` | Observed / Unverified details |
| `BR-007` | Submission Validation | Submit content URL | Membership `Approved`, connected account verified | Validate URL domain matches campaign's `accepted_platforms`, belongs to creator's linked account, and URL is not already submitted | Duplicate URL, private/deleted post, wrong account | `EV-028`, `EV-017` | Proposed / Inferred |
| `BR-008` | Submission Moderation | Clip submitted | Valid submission record | Enters `Pending` → reviewed to `Approved` or `Denied`. Brand/platform can mandate removal/edit within **24 hours** | Appeal / dispute window | `EV-011`, `EV-017`, `EV-021` | Observed / Documented |
| `BR-009` | View Eligibility | View snapshot ingested | Submission `Approved` & campaign `Active` | Only verified views passing bot/geo checks and meeting min-view threshold accrue rewards. Promote.fun also tracks `Total` vs `payable` views | Deleted/private post freezes or claws back fraudulent views | `EV-011`, `EV-017` | Observed / Unverified exact thresholds |
| `BR-010` | Per-Creator & Per-Submission Caps | Cumulative view accrual | `payable_views` calculated | Stop accruing once creator hits `max_payout_per_creator`, submission hits `max_payout_per_submission`, or campaign hits `remaining_budget` | Unpaid overflow views recorded as `capped_views` (never silently discarded) | `EV-011` | Observed (`View cap info`) / Proposed formula |
| `BR-011` | Reward Calculation | Verified views increase | `eligible_views >= min_views` | **Proposed:** `cumulative = floor(eligible_views * cpm_minor / 1000)`; `delta = max(0, cumulative - accrued_already)` inside atomic TX | Pre-approval views rule (see Decision Register) | `EV-011` | Unverified on Promote.fun / Proposed |
| `BR-012` | Budget Allocation | Concurrent creator earnings | Campaign `remaining_pool_minor > 0` | Acquire row lock (`FOR UPDATE`) on `campaign_budget` row before accruing delta; cap final delta to `remaining_pool_minor` | When pool hits `0`, transition campaign to `BUDGET_EXHAUSTED` | `EV-011` | Unverified on Promote.fun / Proposed |
| `BR-013` | Earnings Release | Campaign ends or hold expires | Accrued `Pending` balance > 0 & no open fraud flag | Promote.fun releases earnings to balance after campaign ends (`EV-003`). **Proposed:** Rolling release after configurable hold ($T+7$ days) OR campaign end | Open fraud investigation keeps funds in `Reserved` | `EV-003`, `EV-023` | Documented (`EV-003`) / Proposed |
| `BR-014` | Withdrawal Eligibility | Click `Withdraw` | `available_balance >= min_withdrawal` & KYC verified | Create atomic withdrawal reservation (`Available` → `Withdrawal_Pending`), verify 2FA, dispatch payout | Below min threshold, AML hold, invalid wallet/UPI | `EV-023`, `EV-029` | Unverified modal / Proposed |
| `BR-015` | Brand Deposits & Refunds | Brand funds campaign | Brand org KYC/GST verified | Promote.fun: **all brand deposits are non-refundable** (`EV-017`). **Proposed:** Escrow pool + fee; unspent pool refundable/creditable post-settlement | Active pending-hold liabilities block full refund until settled | `EV-017` | Documented (`EV-017`) / Proposed |
| `BR-016` | IP Commercial License | Creator submits content | Submission accepted | Creator grants Brand worldwide, perpetual, royalty-free commercial license to repost/edit/advertise | Excluded if submission rejected & unused | `EV-017` | Documented (`EV-017`) |
| `BR-017` | Privacy Anonymization | Enable `Private Profile` | Authenticated creator | Hides public profile page, blurs avatar, masks handle (`J***n`) on leaderboards & live feeds | Internal admin/brand reviewers still see verified account for compliance | `EV-013`, `EV-026` | Observed |
| `BR-018` | Unknown Route Handling | Navigate to unknown path | Any | Promote.fun renders empty `/:username` shell (`EV-007`); **Proposed:** Serve HTTP `404` page | Reserved system routes take precedence | `EV-007`, `EV-030` | Observed (Bug) / Proposed |
| `BR-019` | Rate Changes Post-Launch | Brand edits CPM/rules | Campaign already `Active` | **Proposed:** CPM reductions or retroactive rule changes cannot reduce already-accrued earnings; rate increases apply prospectively or require new campaign tier | Emergency brand-safety pause allowed | — | Unknown on Promote.fun / Proposed |
| `BR-020` | Fraud Clawback | Admin confirms bot/stolen views | Fraud flag confirmed | Transition flagged earnings from `Pending`/`Reserved` → `Clawed_Back`, return unreleased escrow to campaign pool, log audit trail | Already-settled withdrawals create negative adjustment / account suspension | `EV-017` | Inferred / Proposed |
| `BR-021` | Dispute / Appeal | Creator appeals `Denied` clip | Within 7 days of denial | Creates `dispute` ticket linked to `submission_id` and snapshot log; Admin adjudicates | Expired appeal window | — | Proposed |
| `BR-022` | Tax / TDS Deduction (India) | Creator payout in INR | Payout crosses statutory threshold | Deduct applicable TDS (e.g., Sec. 194J/194O as advised by CA) and issue Form 16A / ledger line item | PAN not verified → higher withholding rate / payout hold | `EXT-008` | Proposed |

---

## 2. Core State Machines

### A. Campaign Lifecycle (Proposed Full Self-Serve)
```mermaid
stateDiagram-v2
    [*] --> Draft
    Draft --> PendingFunding: Submit Wizard
    PendingFunding --> PendingApproval: Escrow Webhook Confirmed
    PendingApproval --> Scheduled: Admin Approved (future start)
    PendingApproval --> Active: Admin Approved (start <= now)
    PendingApproval --> Refunded: Admin Rejected (Brand Safety)
    Scheduled --> Active: Start Date Reached
    Active --> Paused: Brand / Admin Pauses
    Paused --> Active: Resumed
    Active --> BudgetExhausted: Remaining Pool == 0
    Active --> Ended: End Date Reached
    Paused --> Cancelled: Brand / Admin Cancels
    BudgetExhausted --> Settling: Final View Sync & Hold Window
    Ended --> Settling: Final View Sync & Hold Window
    Cancelled --> Settling: Settle Accrued Valid Views
    Settling --> Completed: All Earnings Released / Refunded
    Completed --> Archived
```

### B. Social Account Verification Lifecycle
```mermaid
stateDiagram-v2
    [*] --> Unverified: Handle Submitted
    Unverified --> OAuthConnected: OAuth Token & Immutable ID Stored
    Unverified --> BioPending: Bio Code Generated
    BioPending --> Verified: Bio Code Matched on Profile
    BioPending --> VerificationFailed: Timeout / Mismatch
    OAuthConnected --> Verified: Account Meets Eligibility
    Verified --> ReauthRequired: Token Revoked / Expired
    ReauthRequired --> Verified: OAuth Refreshed
    Verified --> Suspended: Impersonation / Ban
    Verified --> Disconnected: User Unlinks (if no active lock)
```

### C. Content Submission Lifecycle
```mermaid
stateDiagram-v2
    [*] --> Draft: Optional Pre-Publish Draft
    Draft --> DraftApproved: Brand Approves Draft
    Draft --> ChangesRequested: Brand Requests Edits
    ChangesRequested --> Draft: Resubmitted
    DraftApproved --> PendingReview: Public Post URL Submitted
    [*] --> PendingReview: Direct Post URL Submitted
    PendingReview --> Approved: Brand / Auto-Check Approves
    PendingReview --> Denied: Brand Rejects (Reason Code)
    Denied --> Disputed: Creator Appeals
    Disputed --> Approved: Admin Overturns
    Disputed --> PermanentlyDenied: Admin Upholds
    Approved --> Tracking: View Worker Active
    Tracking --> Flagged: Anomaly / Takedown Detected
    Flagged --> Tracking: Cleared by Admin
    Flagged --> ClawedBack: Fraud Confirmed
    Tracking --> Completed: Campaign Settled / Cap Hit
```

### D. Earnings, Payment, Withdrawal & Fraud Lifecycles
```mermaid
stateDiagram-v2
    direction LR
    state "Earnings Lifecycle" as EL {
        [*] --> AccruedPending: Cumulative Delta > 0
        AccruedPending --> HeldReserved: Fraud Check / Holding Window
        HeldReserved --> Available: Hold Cleared / Campaign Ended
        HeldReserved --> ClawedBack: Fraud Confirmed
        Available --> WithdrawalLocked: Withdrawal Requested
        WithdrawalLocked --> Settled: Payout Confirmed
        WithdrawalLocked --> Available: Payout Failed / Reversed
    }
```

```mermaid
stateDiagram-v2
    direction LR
    state "Brand Payment Order" as BP {
        [*] --> Created
        Created --> Authorized: Gateway Checkout
        Authorized --> Captured: Webhook Verified
        Captured --> AllocatedToEscrow: Ledger Balanced
        Created --> Failed: Timeout / Declined
        AllocatedToEscrow --> PartiallyRefunded: Unspent Pool Returned
    }
    state "Withdrawal Lifecycle" as WL {
        [*] --> Requested
        Requested --> PendingApproval: Risk / Threshold Check
        PendingApproval --> Processing: Dispatched to RazorpayX / Rail
        PendingApproval --> Rejected: Compliance Hold (Refunded to Available)
        Processing --> Settled: Bank UTR / On-Chain Hash Confirmed
        Processing --> Failed: Rail Rejected (Refunded to Available)
    }
    state "Fraud Review Lifecycle" as FR {
        [*] --> OpenFlag: Signal Threshold Exceeded
        OpenFlag --> UnderInvestigation: Assigned to Reviewer
        UnderInvestigation --> ClearedFalsePositive: Resume Earnings
        UnderInvestigation --> ConfirmedAbuse: Clawback + Audit Log
    }
```

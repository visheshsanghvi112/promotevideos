# MASTER RESEARCH REPORT — Promote.fun Deep Audit & Next-Gen Platform Blueprint

**Prepared:** December 17, 2026  
**Status:** Milestone 0 Research Complete — Ready for Architectural & Product Review (No code written)  
**Target Audited:** `https://www.promote.fun/` (Promote Media, Inc.)  
**Audit Coverage:** `14 / 20` discovered routes fully inspected (**70.0%**), `18 / 20` at least partially inspected (**90.0%**); read-only creator session + public site (`EV-001`–`EV-030`, `EXT-001`–`EXT-010`).

---

## 1. Executive Synthesis: What Promote.fun Is & Where It Breaks
Promote.fun is an **alpha-stage CPM short-form video clipping marketplace** (`EV-001`, `EV-002`, `EV-017`) reporting **151,699 users, 200.8K pages, and 3.4B followers** (`EV-006`). Creators register via Email/Password, Passkey, or Google OAuth (`EV-004`), link social pages (`TikTok`, `Instagram`, `YouTube`, `X`, `Facebook`) via `@username` or URL (`EV-022`), join active campaigns (`$2.6k–$25k` budgets, `$0.45–$4.00` CPM, `EV-001`), submit clips, and withdraw **USDC on Solana** after a campaign ends (`EV-003`, `EV-023`).

**Core Strategic Findings:**
1. **Promote.fun has strong creator supply UX, but zero self-serve brand portal:** Brands cannot sign up or launch campaigns themselves; `Launch Your Own Campaign` exits to a 15-minute `cal.com` call (`EV-016`), and every campaign shows `Created by: promote.fun` (`EV-011`).
2. **Weak social ownership proof (`ALPHA`):** Social linking accepts an editable `@username`/URL without visible OAuth or bio-token enforcement (`EV-022`).
3. **Opaque creator rules & payout expectations:** Campaign `Rules` and eligibility thresholds are locked behind `Join Campaign` (`EV-012`), `Withdraw` is disabled at `$0.00` (`EV-029`), Home lacks time-series charts (`EV-019`), and there are no pending-release countdowns.
4. **No India-first rails & no B2B/attribution layer:** Solana-USDC-only payouts exclude INR/UPI/IMPS creators and GST-compliant Indian brands; zero click/conversion attribution or B2B LinkedIn support exists (`EV-010`, `EV-023`).

*(Full details: [`01-executive-summary.md`](./01-executive-summary.md), [`03-page-by-page-audit.md`](./03-page-by-page-audit.md), [`05-brand-portal.md`](./05-brand-portal.md))*

---

## 2. Sitemap, Parity & Feature Roadmap Summary
- **Discovered Routes (`02-platform-sitemap.md`):** 20 routes across `/` (adaptive visitor/creator home), `/campaigns`, `/campaigns/:slug`, `/my-campaigns`, `/wallet`, `/users`, `/:username`, `/leaderboard`, `/account-settings/{general,security,preferences,connected-accounts}`, `/blogs`, `/blogs/:slug`, `/terms-of-service`, `/privacy-policy`, `dashboard.promote.fun` (legacy), and `cal.com/team/promote/discovery`.
- **Master Feature Inventory (`06-master-feature-inventory.md`):** **44 features** classified into **19 P0**, **10 P1**, **12 P2**, **3 P3**.
- **3-Tier Build Strategy (`07-feature-parity-analysis.md`):**
  - *Group A (Parity):* Auth, marketplace discovery/detail, multi-page linking, submission tracking, wallet balances, privacy anonymization (`Private Profile`), leaderboards.
  - *Group B (Fix & Upgrade):* OAuth `platform_account_id` social linking, pre-join eligibility/cap visibility, time-series creator analytics, unlocked payout preview, dual-rail payouts (`INR UPI/IMPS` + global/USDC), proper `404` & Login modal routing.
  - *Group C (Differentiation):* Full Self-Serve Brand Portal + Campaign Wizard + Moderation Inbox, Razorpay Route/X + GST invoicing, Pre-Publication Draft Approval, Fixed/Hybrid reward models, LinkedIn B2B campaigns, and UTM conversion attribution.

---

## 3. Financial Engine & Social Tracking Blueprint
### A. Double-Entry Ledger & Cumulative Accrual (`10-financial-mechanics.md`)
Promote.fun runs on **Vercel + React/Vite + TanStack + Clerk + Convex + Cloudflare R2** (`EV-027`). While Convex excels at live feeds, financial escrow requires **PostgreSQL ACID transactions** (`Supabase`), `BIGINT` minor units (paise/cents), append-only balanced `ledger_entries`, deterministic row locking (`campaign_budgets` → `campaign_participations` → `content_submissions` → `wallet_accounts`), and cumulative earnings math:

$$\text{gross\_cumulative\_minor} = \left\lfloor \frac{\text{eligible\_views} \times \text{cpm\_minor}}{1000} \right\rfloor$$

All **17 mandatory financial edge cases**—including concurrent budget exhaustion, view decreases, duplicate/out-of-order webhooks, payout provider timeouts, fraud clawbacks, min-threshold crossings, and daily reconciliation—are formally specified in [`10-financial-mechanics.md`](./10-financial-mechanics.md).

### B. Legitimate Social API Strategy (`11-social-platform-integrations.md`)
- **Launch Platforms (`$0` API cost):** **YouTube Shorts** (Data API v3 `videos.list` batches 50 IDs for 1 quota unit; 10k units/day free), **Instagram Reels** (Meta Graph API unified `views` metric; requires Business/Creator account + Meta App Review), **TikTok** (Display API; requires creator OAuth + App Audit).
- **Deferred / Phased:** **X (Twitter)** gates scalable impressions behind `$42k/mo` Enterprise (`EXT-007`)—exclude X CPM at launch. **LinkedIn** hides public impressions; launch B2B Fixed/UTM campaigns first while pursuing `r_member_postAnalytics` partner approval (`EXT-006`).
- **Adaptive Worker Pool:** Tiered polling (`1–2h` hot → `6–12h` warm → `24–48h` cool) via Trigger.dev + Upstash Redis (`17-proposed-architecture.md`).

### C. India-First Payment Compliance (`EXT-008`)
Under RBI Payment Aggregator guidelines, marketplaces cannot pool third-party funds indefinitely in an unlicenced current account. Brand funding must use an RBI-authorized PA split/escrow architecture (**Razorpay Route** with sub-merchant KYC, or counsel-approved escrow structure) paired with **RazorpayX** for automated UPI/IMPS creator payouts, PAN/KYC checks, and GST invoicing.

---

## 4. Proposed Architecture, Design & Cost Forecast
- **Proposed Stack (`17-proposed-architecture.md`):** Next.js v16 (App Router, TypeScript) + React 19 + Tailwind v4 + `shadcn/ui` modular monolith → Supabase PostgreSQL (ACID + RLS) + Supabase Auth → Cloudflare R2 (`$0` egress; brand packs/covers only, **no creator video hosting**) → Trigger.dev + Upstash Redis → Razorpay Route/RazorpayX (+ Stripe/USDC) → Sentry + Resend.
- **Design System (`16-proposed-design-system.md`):** Apple/Linear/Stripe-inspired light-first (`#F5F5F7` canvas, `#FFFFFF` surface, `#1D1D1F` text, `#0071E3` accent) with adaptive dark mode (`#0A0A0A` / `#1C1C1E`), mandatory `tabular-nums`, selective header/pill translucency, and restrained spring motion.
- **4-Stage Monthly Infra Estimate (`20-cost-and-scalability.md`):**
  - **100 creators (~500 clips):** `$45–$65/mo`
  - **1,000 creators (~5k clips):** `$120–$190/mo`
  - **10,000 creators (~50k clips):** `$650–$1,250/mo`
  - **100,000 creators (~500k clips):** `$3,500–$7,000+/mo` *(excluding GMV % gateway fees & human trust ops)*

---

## 5. Immediate Next Step: Approval Gate
Review and confirm the **13 architectural, product, and compliance decisions** in [`22-open-questions.md`](./22-open-questions.md) (notably: India-first INR vs. Global USD/USDC, Razorpay Route/PA legal structuring, launch reward models, and LinkedIn Phase 1 vs. Phase 2) before authorizing **Milestone 1** implementation.

# Deliverable 1: Executive Product Summary

## 1. What Promote.fun Actually Does
**Promote.fun** (`https://www.promote.fun/`, operated by **Promote Media, Inc.**) is a **performance-based short-form video distribution ("clipping") marketplace** (`EV-001`, `EV-017`). It connects brands, movie studios, podcasters, musicians, and apps ("Brands") with short-form video creators and theme-page operators ("Creators") who clip, edit, and publish promotional videos on TikTok, Instagram Reels, YouTube Shorts, X, and Facebook (`EV-001`, `EV-003`, `EV-010`).

Rather than negotiating upfront flat sponsorships per creator, Promote.fun standardizes distribution around **Cost Per Mille (CPM) — paying creators per 1,000 verified views** up to campaign and creator caps (`EV-003`, `EV-011`).

---

## 2. How the Marketplace Operates

| Dimension | Verified Behavior on Promote.fun | Evidence |
|---|---|---|
| **Supply Side (Creators)** | Open, self-serve registration via Email/Password, Passkey, or Google OAuth. Creators link social handles (`@username` / URL—no social password required), join active campaigns, unlock full creative briefs/assets, post vertical clips, submit video links, and accrue CPM earnings. | `EV-003`, `EV-004`, `EV-012`, `EV-022` |
| **Demand Side (Brands)** | **Concierge / Sales-led (not self-serve).** No public brand signup, campaign creation wizard, or self-serve pricing exists in the app. Brands click `Launch Your Own Campaign` to book a 15-minute Cal.com discovery call (`cal.com/team/promote/discovery`) and pre-deposit campaign budgets held by Promote Media, Inc. | `EV-016`, `EV-017` |
| **Observed Scale** | Public `/users` directory displays **151,699 users**, **200.8K pages**, and **3.4B followers**. Active campaigns range from **$2,660 to $25,000** in budget and **$0.45 to $4.00 CPM**. | `EV-001`, `EV-006` |
| **Maturity Stage** | Explicitly labeled **`ALPHA`** in the global header and Connected Accounts page, with a legacy submission portal (`dashboard.promote.fun`) still referenced in older blog articles. | `EV-002`, `EV-015`, `EV-022` |

---

## 3. Target Users
1. **Short-Form Clippers & Theme Page Operators (Primary Supply):** Faceless page networks (e.g., movie edits, UFC/sports clips, gaming, memes, music sound pages) and multi-page operators (`king` with 21–37 pages, `memes` with 8 pages) optimizing for aggregate views across dozens of accounts (`EV-007`, `EV-008`, `EV-010`).
2. **Entertainment, Consumer App & Creator Brands (Primary Demand):** Observed campaigns include TV shows, movie trailers, UFC/WWE/FIFA content, mobile games, AI/social apps (`cantina.com`), music audio pushes, and podcasts (`EV-001`, `EV-010`, `EV-011`).

---

## 4. How Creators Earn & Withdraw Money
1. **Join & Create:** Creator joins an active campaign to unlock `Rules` and downloadable `.zip`/`.pdf` asset packs (`EV-012`), then publishes clips meeting page/content rules (`T1/T2` audience, tags, pinned comments, link-in-bio, etc.) (`EV-011`).
2. **Submit & Track:** Creator submits the published post URL; submissions move through `Pending`, `Approved`, or `Denied` (`EV-011`, `EV-021`).
3. **Accrue & Cap:** Verified views accumulate `payable` views at the campaign's `Rate per 1k views`. A `View cap info` tooltip confirms per-creator payout caps exist, causing total campaign views to exceed payable views (`EV-011`).
4. **Release & Payout:** Per the tutorial modal, *"Earnings are added to your promote balance once a campaign ends, withdraw USDC instantly on the Solana blockchain"* (`EV-003`). The Wallet UI shows `Your Earnings`, `Total Balance` (pending + `Reserved Balance`), `Available to withdraw`, and `Solana Withdrawals` (`EV-023`). Terms of Service also allow fiat payouts with applicable processing/network fees (`EV-017`).

---

## 5. How Brands Launch Campaigns (Verified vs. Inferred)
- **Verified (`Observed` / `Documented`):** Brands book a discovery call (`EV-016`), pre-fund a non-refundable campaign deposit held by Promote Media, Inc. (`EV-017`), and campaigns appear authored by `@promote.fun` (`Created by: promote.fun` on inspected campaigns, `EV-011`).
- **Inferred:** Promote's internal operations team currently configures and publishes campaigns on behalf of brands (using an internal admin or Convex dashboard) and handles initial brand onboarding off-platform.

---

## 6. How Rewards & Platform Revenue Are Calculated

### Reward Calculation (Verified vs. Unknown)
- **Verified:** Payouts are denominated in USD (`EV-017`) using per-campaign CPM (`Rate per 1k views`, observed `$0.45`–`$4.00`, `EV-001`, `EV-011`). Per-creator caps limit individual payouts (`EV-011`). Views are subject to automated and manual fraud/region screening (`EV-017`).
- **Unverified / Unknown:** Exact minimum view thresholds per clip, exact rounding formula (floor vs. pro-rata), exact budget-race behavior when multiple creators accrue views simultaneously near depletion, and whether views accrued prior to submission approval count (`EV-028`).

### Platform Revenue Model (Hypothesis / Inferred)
- **Unverified externally:** No public fee schedule is published (`EV-001`, `EV-017`).
- **Inferred:** Because brand deposits are non-refundable (`EV-017`) and brands negotiate via sales calls (`EV-016`), Promote Media, Inc. likely generates revenue via a **platform take-rate / management markup** between the brand's funded budget/CPM and the creator's displayed CPM, plus potential unclaimed/capped remainder or withdrawal spreads (`EV-017`).

---

## 7. Strongest Product Features
1. **Low-Friction Creator Onboarding:** Social linking via `@username`/URL without requiring OAuth passwords (`EV-003`, `EV-022`), plus multi-page portfolio management (`EV-007`, `EV-022`).
2. **Real-Time Social Proof & Transparency:** Live Community Activity ticker (`EV-001`), live per-campaign submission feeds, public budget utilization bars (`Paid` vs. `Remaining`), and global/campaign leaderboards (`EV-008`, `EV-011`, `EV-013`).
3. **Privacy-Aware Competition:** `Private Profile` mode blurs avatars and anonymizes usernames (`J***n`) on public leaderboards and live feeds without hiding aggregate campaign progress (`EV-013`, `EV-026`).
4. **Viral Loop Built Into Wallet:** Native `Revenue Card` generator lets creators export customized `16:9` / `9:16` earnings cards straight to Discord or clipboard (`EV-023`).
5. **Fast Crypto Rail:** Instant Solana USDC withdrawals bypass cross-border banking friction for global clippers (`EV-003`, `EV-023`).

---

## 8. Most Significant Limitations (Opportunities for Our Platform)
1. **Zero Self-Serve Brand Portal:** Brands cannot sign up, configure campaigns, fund escrow, review submissions, or view private ROI analytics themselves (`EV-016`).
2. **Weak Social Ownership Verification (`ALPHA`):** Connecting an account only asks for `@username` or profile URL in the inspected flow (`EV-022`), leaving unclear/fragile ownership enforcement if unverified handles are entered.
3. **Crypto-Only Observed Payout UI:** Solana USDC excludes mainstream Indian/global creators and corporate brands needing **INR / UPI / bank transfers / GST invoices / Razorpay** (`EV-023`, `EXT-008`).
4. **No Attribution Beyond Raw Views:** No UTM click tracking, conversion attribution, or ROAS metrics—only top-of-funnel video views (`EV-011`).
5. **Thin Analytics & Broken Edge UX:** No time-series performance charts on creator Home (`EV-019`); unauthenticated `/campaigns` forces an abrupt Google OAuth redirect instead of the Login modal (`EV-009`); unknown paths (`/faq`, `/referrals`) render broken empty profile shells instead of 404s (`EV-007`, `EV-030`); disabled `Withdraw` button hides payout rules (`EV-023`).
6. **Entertainment-Only Formats:** Limited to short-form video clipping; no support for **B2B / LinkedIn posts & carousels**, fixed retainers, or hybrid performance models (`EV-010`).

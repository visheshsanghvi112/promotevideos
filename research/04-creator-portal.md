# Creator Portal Deep Audit (`promote.fun`)

This document synthesizes Phases 2 (Sections 8–16) across all inspected Creator screens.

## 1. Creator Dashboard Information Hierarchy (`/`)
- **Can a creator immediately answer the 6 core questions?**
  1. *How much money have I earned?* **Yes** (`Total Earnings` & `Pending Earnings` on Home, `EV-019`).
  2. *How much money can I withdraw?* **Partially** — `/wallet` separates `Available to withdraw` vs `Total Balance`, and top bar shows `$0.00`, but Home only shows `Total` and `Pending` (`EV-019`, `EV-023`).
  3. *What content is generating earnings?* **No** on Home — there is no top-performing clip breakdown; users must go to `/my-campaigns` (`Top Campaigns`) or individual `/campaigns/:slug` pages (`EV-019`, `EV-021`).
  4. *Which campaigns should I join?* **Weakly** — Active carousel shows only cover, platform icons, total budget, and CPM; no niche matching, remaining budget filter, or eligibility check (`EV-001`, `EV-010`).
  5. *What requires my attention?* **Minimal** — Only profile cover banner and `"Connect an account"` banner appear on a new account (`EV-019`).
  6. *When will my pending earnings become available?* **No** — No countdown, holding period, or campaign-end payout date is shown in the UI (`EV-019`, `EV-023`).

## 2. Campaign Discovery & Detail Mechanics (`/campaigns`, `/campaigns/:slug`)
- **Discovery Controls:** Search by text, Sort (`Newest`, `Oldest`, `Highest Budget`, `Highest CPM`), Platform (`YouTube`, `TikTok`, `Instagram`, `X`, `Facebook`), and dynamic niche `Labels` with item counts (`EV-010`).
- **Missing Marketplace Filters:** Remaining budget > X%, minimum view requirement, country/language match, campaign type, and bookmarked/saved campaigns.
- **Detail Page Structure (`EV-011`, `EV-012`, `EV-013`):**
  - Left column tabs: `Overview` (brief, rules summary, accepted niches, submitted/approved/pending/denied counts, budget progress bar, live submissions), `Rules` (locked behind `Join Campaign` — shows teaser categories for Page Requirements, Content Requirements, and `.zip`/`.pdf` Resources), and `Leaderboard` (Top 3 podium + paginated creator rankings).
  - Right rail: `Live`/`Ended` badge, Budget `Paid` vs `left`, `Rate per 1k views`, Accepted Platforms, `Total Views` vs `payable` views (with `View cap info` tooltip), `Total Submissions`, `Join Campaign`.

## 3. Social Account Linking (`/account-settings/connected-accounts`)
- Marked **`ALPHA`** (`EV-022`). Supports **Instagram, TikTok, YouTube, X (Twitter), Facebook** (no LinkedIn).
- Step 2 prompts only for `@username` or profile link (*"No login or passwords required"*, `EV-003`, `EV-022`).
- Table tracks `Account`, `Followers`, `Last Updated At`, `Videos Posted`, `Total Views`, `Status`, `Actions`.
- **Gap:** Relying on editable `@username`/URL without immutable platform IDs or OAuth/bio-token checks creates impersonation and multi-account claim risks unless verified separately post-submission (`EV-022`).

## 4. Content Submissions & View Tracking
- **Submission Flow:** Gated inside joined campaigns on `/campaigns/:slug` or `/my-campaigns` (`EV-028` unverified due to strict read-only rule).
- **Observed Statuses (`EV-011`, `EV-021`):**
  - Campaign membership statuses: `Approved`, `Pending`, `Denied`.
  - Video submission statuses: `Approved` (green), `Pending` (amber), `Denied` (red).
- **View Tracking (`EV-011`, `EV-019`, `EV-021`):**
  - Tracks `Total Views`, `payable` views (capped per creator), and per-campaign view/earnings totals.
  - Tutorial Slide 4 shows sample metrics (`Total Views`, `Likes`, `Comments`, `Shares`, `Earnings`, `Reach`), though live creator screens inspected only surfaced views, posts, approval rate, and earnings (`EV-003`, `EV-019`).
  - **Missing Explanations:** No visible polling interval, sync timestamp on campaign stats, pre-approval view eligibility rule, or deleted-post handling rule in the UI (ToS Sec. 7 mentions automated + manual verification and 24h takedown compliance, `EV-017`).

## 5. Wallet, Earnings & Gamification (`/wallet`, `/account-settings/*`, `/leaderboard`)
- **Payout Rail:** Instant **USDC on Solana** once a campaign ends (`EV-003`, `EV-023`); ToS permits fiat or crypto (`EV-017`).
- **Balances:** `Lifetime Earnings`, `24h Earnings`, `Total Balance` (*"Funds pending your next payout"*), `Reserved Balance`, `Available to withdraw` (`EV-023`).
- **Viral Growth Loop:** `Revenue Card` modal generates `16:9` / `9:16` branded graphics with `Share to Discord`, `Download image`, and `Copy image to clipboard` (`EV-023`).
- **Gamification:** `Level 1 (0 / 1200 XP)` + shield badge on profiles (`EV-007`, `EV-024`), global leaderboard (`EV-008`), per-campaign leaderboards (`EV-013`), and `Private Profile` anonymization (`EV-026`).
- **Support & Settings:** Discord (`discord.gg/promote`), Telegram priority handle in profile settings (`EV-024`), Clerk security (`Password`, `Passkey`, `2FA`, `Active devices`, 7-day soft-delete, `EV-025`), and granular notification preferences (`EV-026`).

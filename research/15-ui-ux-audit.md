# Deliverable: Existing Platform UI/UX Audit (`promote.fun`)

## 1. Visual Design System Observed (`EV-001`, `EV-010`, `EV-019`, `EV-023`)
- **Theme Mode:** Dark-only (`<html class="dark">`, canvas `#131415`).
- **Color Palette:**
  - Background: `#131415` near-black; cards/sidebar `#18191b`–`#1c1d1f` with subtle 1px hairline borders.
  - Primary Accent: Electric lime green (`~#9EFF3E` / `#84cc16`) on CTAs (`Register`, `My Campaigns`, `Login`), active tabs, and live activity row highlight.
  - Semantic Status Colors: Green (`Approved`), Amber (`Pending`, `ALPHA` badge), Red (`Denied`).
- **Typography:** Self-hosted **`Space Grotesk`** variable font (`woff2`), bold uppercase display titles, clean tabular numeric alignments for budgets/CPMs.
- **Card & Surface Language:** Rounded portrait campaign cards (`~16px` radius) with top gradient scrims, top-right platform badges, bottom frosted-glass (`backdrop-blur`) budget & CPM pills; subtle dark surfaces without heavy drop shadows.
- **Motion & Graphics:** `@rive-app/webgl2` interactive hero/assets + `Motion` (`AnimatePresence`) modal transitions.
- **Mobile Responsiveness (`390x844`):** Sidebar collapses behind top-left hamburger toggle; carousels scroll horizontally (~1.5 cards visible); authenticated dashboard cards stack vertically cleanly (`EV-001`, `EV-019`).

---

## 2. Identified UX Weaknesses (14 Concrete Findings)

| ID | Screen | Observed UX Weakness | User Impact | Evidence |
|---|---|---|---|---|
| `UX-01` | `/campaigns` | Unauthenticated click forces immediate full-page Google OAuth redirect instead of opening the Login modal | Locks out Email/Password and Passkey users and surprises visitors | `EV-009` |
| `UX-02` | `/campaigns/:slug` | `Rules` tab is blurred/locked behind `Join Campaign` | Creators cannot check follower, country (`T1, T2`), or content rules before joining | `EV-012` |
| `UX-03` | `/`, `/campaigns` | Campaign cards omit **Remaining Budget**, **Min Views**, and **End Date** | Creators waste clicks opening nearly-exhausted or ended campaigns | `EV-001`, `EV-010` |
| `UX-04` | `/campaigns/:slug` | Exact per-creator cap dollar figure and minimum view threshold are hidden on Overview/Sidebar | Creators cannot forecast maximum earnings on a campaign | `EV-011` |
| `UX-05` | `/` (Auth Home) | No time-series views/earnings chart or date-range filter | Creators cannot see if views are growing or stalling today vs. last week | `EV-019` |
| `UX-06` | `/`, `/wallet` | No explanation or countdown for when `Pending Earnings` become `Available` | Creates payout anxiety and Discord support tickets | `EV-019`, `EV-023` |
| `UX-07` | `/wallet` | `Withdraw` button is completely disabled at `$0.00` | New creators cannot view minimum withdrawal amount, network fees, or save a payout destination | `EV-023`, `EV-029` |
| `UX-08` | `/account-settings/connected-accounts` | Linking asks only for `@username`/URL with `ALPHA` warning | Unclear trust model and potential ownership disputes | `EV-022` |
| `UX-09` | `/:username` | Unknown paths (`/faq`, `/referrals`) silently render an empty `Profile \| promote.fun` shell instead of a `404` page | Confusing dead-end navigation | `EV-007`, `EV-030` |
| `UX-10` | Global Footer / Docs | No dedicated `/faq` or Help Center page; users must join Discord or read blog posts | Increases support load for basic payout/tracking questions | `EV-001`, `EV-007` |
| `UX-11` | `/blogs/:slug` | Articles still link to legacy `dashboard.promote.fun` with incompatible login | Confuses new creators who try their `promote.fun` credentials there | `EV-015` |
| `UX-12` | Global Network | `/ingest/e/` and `/ingest/flags/?v=2` throw HTTP `405` errors on every navigation | Noisy console / broken telemetry proxy | `EV-027` |
| `UX-13` | Global Header | `Email only` notification preference hides the top-bar Bell icon entirely | Users may think notifications broke rather than being muted | `EV-026` |
| `UX-14` | Brand Acquisition | `Launch Your Own Campaign` exits to an external Cal.com link with zero pricing/ROI preview | High friction for modern SaaS/D2C marketers expecting self-serve checkout | `EV-016` |

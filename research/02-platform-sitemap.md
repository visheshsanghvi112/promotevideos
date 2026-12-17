# Deliverable 2: Complete Platform Sitemap

## 1. Visual Sitemap (Mermaid)

```mermaid
flowchart TD
    ROOT["/ (Home Dashboard / Landing)"] --> AUTH["Modal: Login / Register"]
    ROOT --> TUT["Modal: Welcome to Promote (6-Slide Tutorial)"]
    ROOT --> ALPHA["Dialog: Alpha Release Info"]
    ROOT --> COOKIE["Dialog: Cookie Settings"]
    ROOT --> NOTIF["Dialog: Notifications [Auth]"]

    ROOT --> USERS["/users (Community Directory)"]
    USERS --> PROFILE["/:username (Public Profile)"]

    ROOT --> LB["/leaderboard (Global Rankings)"]
    LB --> PROFILE

    ROOT --> CAMP_DIR["/campaigns (Marketplace) [Auth]"]
    CAMP_DIR --> CAMP_DET["/campaigns/:slug (Campaign Detail)"]
    CAMP_DET --> CAMP_OV["Tab: Overview"]
    CAMP_DET --> CAMP_RU["Tab: Rules [Locked until Joined]"]
    CAMP_DET --> CAMP_LB["Tab: Leaderboard"]

    ROOT --> MY_CAMP["/my-campaigns [Auth]"]
    MY_CAMP --> CAMP_DET

    ROOT --> WALLET["/wallet [Auth]"]
    WALLET --> REV_CARD["Modal: Revenue Card Generator [Auth]"]
    WALLET --> WITHDRAW["Modal: Withdraw USDC [Auth, Disabled at $0]"]

    ROOT --> SETTINGS["/account-settings/* [Auth]"]
    SETTINGS --> SET_GEN["/account-settings/general (Profile & XP)"]
    SETTINGS --> SET_SEC["/account-settings/security (Clerk Security & Delete)"]
    SETTINGS --> SET_PREF["/account-settings/preferences (Privacy & Notifications)"]
    SETTINGS --> SET_CONN["/account-settings/connected-accounts (Social Pages)"]
    SET_CONN --> CONN_MODAL["Modal: Connect Your Account"]

    ROOT --> BLOGS["/blogs (Blog Index)"]
    BLOGS --> BLOG_POST["/blogs/:slug (Article)"]
    BLOG_POST -.-> LEGACY["dashboard.promote.fun (Legacy Portal)"]

    ROOT --> TOS["/terms-of-service"]
    ROOT --> PRIV["/privacy-policy"]

    ROOT -.-> EXT_CAL["cal.com/team/promote/discovery (Brand Call)"]
    ROOT -.-> EXT_DISC["discord.gg/promote (Live Support)"]
    ROOT -.-> EXT_IG["instagram.com/promote"]
    ROOT -.-> EXT_TG["t.me/promotefun"]
```

---

## 2. Comprehensive Route & Modal Inventory Table

| Page / Overlay | Exact Route | User Role | Parent Page | Purpose | Tabs and Subsections | Access Status | Evidence |
|---|---|---|---|---|---|---|---|
| Landing / Creator Home | `/` | Visitor / Creator | — | Public marketing showcase (unauth) or Creator KPI dashboard (auth) | Hero/Greeting, Summary Card, Earnings/Views/Submissions Cards, Active Carousel, Complete Carousel, Live Community Activity | Fully inspected | `EV-001`, `EV-019` |
| Users Directory | `/users` | Visitor / Creator | `/` | Browse & search all creators with global user/page/follower counters | Search, Sort (`Most Followers`), Paginated User Grid | Fully inspected | `EV-006` |
| Public User Profile | `/:username` | Visitor / Creator | `/users`, `/leaderboard` | Display creator stats, XP level, bio, and joined campaign earnings | Profile Header, Level/XP Bar, Stats, Joined Campaigns List | Fully inspected | `EV-007` |
| Global Leaderboard | `/leaderboard` | Visitor / Creator | `/` | Rank top creators by Views, Followers, or Lifetime Paid | Sort Tabs (`Views`, `Followers`, `Paid`), Top 3 Podium, Rankings Table | Fully inspected | `EV-008` |
| Campaigns Marketplace | `/campaigns` | Creator (Auth required) | `/` | Search, filter, and browse all active and completed campaigns | Search, Sort, Platform Filter, Labels Filter, Active Grid, Complete Grid | Fully inspected (Auth); Redirects to OAuth when logged out | `EV-009`, `EV-010` |
| Campaign Detail | `/campaigns/:slug` | Visitor / Creator | `/`, `/campaigns`, `/my-campaigns` | View campaign brief, budget, CPM, live submissions, rules, and leaderboard | `Overview`, `Rules` (locked pre-join), `Leaderboard`, Right Rail (`Join Campaign`) | Partially inspected (`Rules` locked pre-join) | `EV-011`, `EV-012`, `EV-013` |
| My Campaigns | `/my-campaigns` | Creator (Auth required) | `/` | Manage joined campaigns, membership statuses, and campaign-level stats | KPI Card, Top Campaigns (`By Earnings`/`By Views`), Tabs (`All`, `Active`, `Completed`), Membership & Archived filters | Partially inspected (empty state; post-join submission gated) | `EV-021`, `EV-028` |
| Wallet | `/wallet` | Creator (Auth required) | `/` (Top Bar `$0.00`) | View earnings, pending/reserved/available balances, and Solana withdrawal history | `Your Earnings`, `Total Balance`, `Available to withdraw`, Tabs (`Campaigns`, `Transactions`), `Solana Withdrawals`, `Wallet Transactions` | Partially inspected (`Withdraw` modal disabled at `$0.00`) | `EV-023`, `EV-029` |
| Account Settings — Profile | `/account-settings/general` | Creator (Auth required) | Profile Menu | Edit avatar, cover, username, bio, Telegram handle; view XP & earnings breakdown | Avatar/Cover, Level/XP, Earnings Summary, Profile Form, Priority Support | Fully inspected | `EV-024` |
| Account Settings — Security | `/account-settings/security` | Creator (Auth required) | `/account-settings/general` | Manage Clerk email/Google links, password, passkey, 2FA, sessions, deletion | Clerk `<UserProfile />` (`Profile`, `Security`), `Delete account…` | Fully inspected (destructive actions not clicked) | `EV-025` |
| Account Settings — Preferences | `/account-settings/preferences` | Creator (Auth required) | `/account-settings/general` | Toggle profile privacy anonymization and notification delivery channels | `Privacy` (`Private Profile` switch), `Notifications` radio group | Fully inspected | `EV-026` |
| Connected Accounts | `/account-settings/connected-accounts` | Creator (Auth required) | Home / Profile Menu / Settings | View, filter, and link social media pages (`Instagram`, `TikTok`, `YouTube`, `X`, `Facebook`) | Alpha Banner, Platform Filter, Connected Accounts Table | Fully inspected (empty state) | `EV-022` |
| Blog Index | `/blogs` | Visitor / Creator | Footer `Blog` | SEO & educational guides for clippers and theme pages | Article Cards Grid (10 articles) | Fully inspected | `EV-014` |
| Blog Article | `/blogs/:slug` | Visitor / Creator | `/blogs` | Long-form guide on clipping/monetization | Article Header, Cover Image, Prose, CTAs | Fully inspected (`/blogs/what-is-clipping`) | `EV-014` |
| Legacy Submission Portal | `https://dashboard.promote.fun/` | Legacy User | `/blogs/:slug` | Temporary/legacy email-password submission portal | Login Form (`Email`, `Password`) | Partially inspected (Auth required) | `EV-015` |
| Terms of Service | `/terms-of-service` | Visitor / Creator | Footer | Legal contract covering escrow, non-refundable deposits, IP license, arbitration | 19 Numbered Sections | Fully inspected | `EV-017` |
| Privacy Policy | `/privacy-policy` | Visitor / Creator | Footer | Data collection, retention, 7-day deletion, GPC compliance | Numbered Sections | Fully inspected | `EV-018` |
| Brand Discovery Booking | `https://cal.com/team/promote/discovery` | Prospective Brand | Footer `Launch Your Own Campaign` | Book 15-min onboarding call with Promote team | Cal.com 15-min slot picker | Fully inspected (unbooked) | `EV-016` |
| Referrals Route *(Legacy/Hidden)* | `/referrals` | — | Bundle chunks (`referrals-*.js`) | Referenced in JS assets; falls through to `/:username` shell in live app | N/A | Unavailable / Fallthrough | `EV-030` |
| Self-Serve Brand Portal | *None* | Brand / Advertiser | — | Create, fund, and moderate campaigns directly | N/A | Inaccessible / Not implemented | `EV-016` |

### Modals & Drawers (Without Independent URLs)

| Modal / Drawer | Parent Route(s) | Triggering Action | Purpose | Access Status | Evidence |
|---|---|---|---|---|---|
| `Login or Register` Modal | `/` (and global) | Click `Login`, `Register`, or `Join Campaign` (unauth) | Authenticate via Email/Username+Password, Passkey, or Google OAuth; register new user | Fully inspected (not submitted) | `EV-004` |
| `Welcome to Promote` Tutorial | Global Header | Click `?` icon | 6-slide interactive onboarding walkthrough | Fully inspected | `EV-003` |
| `Alpha release information` | Global Header | Click `ALPHA` pill | Explains alpha status and links to Discord support | Fully inspected | `EV-002` |
| `Cookie settings` Modal | Global Footer / Banner | Click `Cookie settings` | Toggle analytics cookie consent | Fully inspected | `EV-005` |
| `Notifications` Dialog | Global Header [Auth] | Click Bell icon | View alerts and `Mark all read` | Fully inspected (empty) | `EV-020` |
| `Connect Your Account` Modal | Home, `/my-campaigns`, `/account-settings/connected-accounts` | Click `Connect Account` / `+` | 2-step flow: pick platform → enter `@username` or profile URL | Fully inspected (Step 1 & 2; not submitted) | `EV-022` |
| `Revenue Card` Modal | `/wallet` | Click `Share Earnings` | Customize & export `16:9` / `9:16` earnings card image | Fully inspected | `EV-023` |
| `Withdraw` Modal | `/wallet` | Click `Withdraw` | Request Solana USDC payout | Blocked by `$0.00` balance (button disabled) | `EV-029` |
| `Submit Video` Modal | `/campaigns/:slug` | Submit clip post-join | Submit social video URL to campaign | Blocked by write rule (requires joining campaign) | `EV-028` |

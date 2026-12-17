# Deliverable 3: Page-by-Page Functional Documentation

> Every discovered route and primary modal is documented below using only verified observations (`EV-001`–`EV-030`). Unknown or gated interactions are explicitly marked.

---

## PG-01: Landing Page / Creator Home Dashboard

- **Page ID:** `PG-01`
- **Exact URL:** `https://www.promote.fun/` (`https://promote.fun/` redirects via `308`)
- **User Role:** Unauthenticated Visitor / Authenticated Creator
- **Access Requirements:** Publicly accessible; adapts layout post-authentication.
- **Purpose:** Value-prop acquisition & marketplace showcase (visitor) or daily earnings/submission hub (creator).
- **Navigation Entry Points:** Root URL, Left Sidebar `Home`, Brand logo `Promote`.
- **Layout Description:** Fixed collapsible left sidebar (`GENERAL`, `ACTIVITY`, `SUPPORT`), sticky top bar, central scrolling feed, global footer.
- **Displayed Data Fields:**
  - *Unauthenticated:* Hero banner (`/images/hero-banner.png`), headline (`"Promote turns short-form videos into real money."`), creator/brand subcopy, Active carousel (15 cards), Complete carousel (15 cards), Live Community Activity table (`PLATFORM | USER | CAMPAIGN | TIME`).
  - *Authenticated Adds:* Profile completion banner (`cover image`), greeting (`Welcome Back, [REDACTED_USER]`), Summary Card (avatar, username, `member since`, `Approval Rate`, `Followers`, `Pages`, `Campaigns`), Earnings Card (`Total Earnings` with eye toggle, `Pending Earnings`), `Total Views` Card (total + 3 colored breakdown pills: green eye, amber eye-scan, red eye-off), `Submissions` Card (total + 3 colored breakdown pills: green video, amber clapperboard, red video-off).
- **Available Actions:** Toggle sidebar; open `ALPHA`, `?` Tutorial, Notifications, Wallet (`$0.00`), Profile menu; `Add now` / `Dismiss` profile banner; `Edit profile`; `Connect an account`; `Manage connected pages (+)`; toggle earnings visibility; click `My Campaigns`; click `View all` (`/campaigns`); click any campaign card or live activity row.
- **Form Fields / Filters / Sorting / Tabs:** None on `/`.
- **Modals:** `Login or Register`, `Welcome to Promote` (6 slides), `Alpha release information`, `Cookie settings`, `Notifications`, `Connect Your Account`.
- **Drawers:** Mobile sidebar drawer at `390x844`.
- **Loading / Empty / Error States:** Zero-state metrics (`0`, `$0.00`, `Approval Rate: N/A`) paired with `"Connect an account to get started"` CTA banner.
- **Related Pages:** `/campaigns`, `/my-campaigns`, `/wallet`, `/account-settings/connected-accounts`, `/users`, `/leaderboard`.
- **Visible Business Rules:** Campaign cards only display Total Budget and CPM on the home carousel; live activity feed masks usernames (`h***e`).
- **Dependencies:** Clerk auth state, Convex real-time queries for activity feed & user stats, Cloudflare R2 for covers.
- **Mobile Behavior:** Sidebar collapses into toggle drawer; dashboard cards stack vertically; carousels scroll horizontally showing ~1.5 cards.
- **UX Weaknesses:** No time-series view/earnings chart; no date-range selector; no "Recommended for your niche" or "Action Required" checklist beyond connecting a social account.
- **Potential Improvements:** Add 7d/30d performance sparkline, pending-to-available payout countdown, and personalized campaign matches.
- **Evidence References:** `EV-001`, `EV-002`, `EV-003`, `EV-019`, `EV-020`.
- **Unknown / Inaccessible:** Behavior when a user has active earnings, pending reviews, or rejected videos.

---

## PG-02: Campaigns Marketplace

- **Page ID:** `PG-02`
- **Exact URL:** `https://www.promote.fun/campaigns`
- **User Role:** Authenticated Creator
- **Access Requirements:** Authentication required. Unauthenticated visits redirect immediately to Clerk Google OAuth (`EV-009`).
- **Purpose:** Browse, search, filter, and sort all active and completed campaigns.
- **Navigation Entry Points:** Left Sidebar `Campaigns`, Home `View all`.
- **Layout Description:** Page header (`Explore Campaigns`), filter toolbar, `Active` grid, pagination bar, `Complete` grid below.
- **Displayed Data Fields (per Card):** Cover image, top-left category label pill (`Movie`, `Content`, `Music`, `Podcast`, `Gaming`, `TV`), top-right accepted platform icons (`YouTube`, `TikTok`, `Instagram`, `X`, `Facebook`), bottom-left Total Budget (`$X,XXX.XX`), bottom-right CPM (`$X.XX`).
- **Available Actions:** Type search query, change sort, select platform, select niche label, change page size, paginate, open campaign card.
- **Form Fields / Filters / Sorting:**
  - Search input: `Search campaigns...`
  - Sort dropdown: `Newest`, `Oldest`, `Highest Budget`, `Highest CPM`
  - Platform filter: `All Platforms`, `YouTube`, `TikTok`, `Instagram`, `X`, `Facebook`
  - Labels filter (live counts): `All Labels`, `Content (16)`, `Edits (3)`, `Fanpages (1)`, `Gaming (7)`, `Memes (3)`, `Movie (11)`, `Music (23)`, `Podcast (2)`, `Sound (1)`, `The Beast Trailer (1)`, `TV (10)`.
  - Pagination: Page size selector (default `15`).
- **Tabs / Modals / Drawers:** None dedicated; uses global modals.
- **Loading / Empty / Error States:** Not observed empty due to active inventory.
- **Related Pages:** `/campaigns/:slug`, `/my-campaigns`.
- **Visible Business Rules:** Completed campaigns remain visible in a secondary `Complete` section below `Active`.
- **UX Weaknesses:** Cards omit **Remaining Budget**, **Minimum View Requirement**, and **Time Left / End Date**—creators must open every campaign to check if budget is nearly gone or if they meet follower/country eligibility (`EV-010`, `EV-011`). Abrupt Google OAuth redirect when logged out breaks email/passkey login flow (`EV-009`).
- **Potential Improvements:** Show remaining budget %, min views, country/follower eligibility match badge, and a "Saved/Bookmarked" filter.
- **Evidence References:** `EV-009`, `EV-010`.

---

## PG-03: Campaign Detail Page

- **Page ID:** `PG-03`
- **Exact URL:** `https://www.promote.fun/campaigns/:slug` (inspected: `/campaigns/tv-show-3`, `/campaigns/cantina-memes-2`, `/campaigns/the-weeknd-1`)
- **User Role:** Visitor / Authenticated Creator
- **Access Requirements:** Overview and Leaderboard tabs are public; `Rules` tab is blurred/locked behind `Join Campaign` (`EV-012`).
- **Purpose:** Communicate campaign brief, financial pool, rules, assets, live submissions, and creator leaderboard, and convert creators to join.
- **Navigation Entry Points:** Any campaign card on `/`, `/campaigns`, `/my-campaigns`, or live feed row.
- **Layout Description:** 2-column layout — Left main column (Breadcrumb, Title, Author, Launch Date, 3-Tab body) + Right sticky summary rail.
- **Displayed Data Fields:**
  - *Header:* Breadcrumb (`Home > [Title]`), `Created by: promote.fun`, `Launch Date`.
  - *Overview Tab:* Brief description, external links (e.g., `cantina.com`, TikTok audio link), `Rules Overview` bullet list (tags, pinned comment, link-in-bio + 7-day retention, drive-only footage), `Accepted Niches`, `Campaign Overview` counters (`Submitted Videos`, `Approved`, `Pending`, `Denied`, `Budget` progress bar `Paid` vs. `Remaining`), `Live Submissions` feed.
  - *Rules Tab (Locked teaser):* Headings for **Page Requirements** (`Audience & Engagement T1, T2`, `Language`, min account age, min followers), **Content Requirements**, and **Resources** (`.zip` assets pack, `.pdf` guidelines).
  - *Leaderboard Tab:* Top 3 podium (`1 place`, `2 place`, `3 place` with views & `$Earned`) + paginated `Leaderboard — Top 24` (`RANK | PLATFORM | USER | POSTS | VIEWS | EARNED`).
  - *Right Rail:* Cover image with `Live` or `Ended` badge, `Budget` (`Paid` vs. `left`), `Rate per 1k views`, `Accepted Platforms`, `Total Views` + `payable` views + **`View cap info`** tooltip, `Total Submissions`, `Join Campaign` button.
- **Available Actions:** Switch tabs (`Overview`, `Rules`, `Leaderboard`), hover `View cap info`, click external asset/brand links, click `Join Campaign` (triggers Login modal if unauth; mutates membership if auth).
- **Visible Business Rules:**
  - Per-creator payout caps exist (`"Some creators have reached payment caps, which is why total views is higher than payable views"`).
  - Private profiles appear anonymized (`x***y`) on campaign leaderboards (`EV-013`).
  - Rules & downloadable brand packs are gated behind joining (`EV-012`).
- **UX Weaknesses:** Locking `Rules` and follower/geo requirements behind `Join Campaign` forces creators to join blind before knowing if their account qualifies (`EV-012`). No clear display of exact per-creator cap dollar figure, min views per clip, or campaign end date on the Overview/Sidebar.
- **Potential Improvements:** Display eligibility requirements (`Min Followers`, `Target Countries`, `Per-Creator Cap`, `Min Views`) transparently *before* joining; lock only private download links if needed.
- **Evidence References:** `EV-011`, `EV-012`, `EV-013`, `EV-028`.
- **Unknown / Inaccessible:** Full unlocked `Rules` tab content and post-join `Submit Video` modal (`EV-028`).

---

## PG-04: My Campaigns

- **Page ID:** `PG-04`
- **Exact URL:** `https://www.promote.fun/my-campaigns`
- **User Role:** Authenticated Creator
- **Access Requirements:** Authentication required.
- **Purpose:** Manage joined campaigns, track membership approval status, and monitor personal campaign earnings/views.
- **Navigation Entry Points:** Left Sidebar `My Campaigns`, Home `My Campaigns` CTA, Profile Menu `Go to My Campaigns`.
- **Layout Description:** Top 2-card KPI + Top Campaigns row, filter toolbar, campaign list/empty state.
- **Displayed Data Fields:**
  - *KPI Card:* `Total Earned` (eye toggle), `Total Views`, `Approval Rate` (`0%`), `Videos` (`0` + green/amber/red pills), `Campaigns (0)`, `Pages (0)`.
  - *Top Campaigns Card:* Toggle `By Earnings` / `By Views` (empty: `"No campaign data yet"`).
- **Available Actions:** Search (`Search campaigns by title...`), filter by status tab (`All`, `Active`, `Completed`), filter by `Membership: All` (`All`, `Approved`, `Pending`, `Denied`), sort (`Newest First`, `Oldest First`, `Most Earnings`, `Most Views`), toggle `Archived only`, click `Pages (0)` to connect accounts.
- **Empty State:** `"No campaigns yet. Join a campaign to get started!"`
- **Visible Business Rules:** Campaign membership itself has an approval workflow (`Approved`, `Pending`, `Denied`) separate from individual video submission statuses (`EV-021`).
- **Evidence References:** `EV-021`, `EV-028`.
- **Unknown / Inaccessible:** Populated campaign cards and inline submission/archive actions when ≥1 campaign is joined.

---

## PG-05: Wallet & Payouts

- **Page ID:** `PG-05`
- **Exact URL:** `https://www.promote.fun/wallet`
- **User Role:** Authenticated Creator
- **Access Requirements:** Authentication required.
- **Purpose:** Track lifetime/24h/pending/reserved/withdrawable balances, generate shareable revenue cards, and withdraw USDC on Solana.
- **Navigation Entry Points:** Top Bar Wallet Pill (`$0.00`).
- **Layout Description:** 3-card balance header row + segmented tabs (`Campaigns` | `Transactions`) + two history tables (`Solana Withdrawals`, `Wallet Transactions`).
- **Displayed Data Fields:**
  - Card 1 (`Your Earnings`): Period selector (`Lifetime`, `Weekly`, `Monthly`, `Yearly`), `Lifetime Earnings`, `24h Earnings`, `Share Earnings` button.
  - Card 2 (`Total Balance`): *"Funds pending your next payout"* — `Total Balance`, `Reserved Balance`.
  - Card 3 (`Available to withdraw`): *"Funds ready to be withdrawn"* — `$0.00`, `Withdraw` button (disabled at `$0.00`).
- **Modals:**
  - `Revenue Card`: Color picker, background preset (`Cash`, etc.), aspect ratio (`16:9` / `9:16`), username toggle, `Share to Discord`, `Download image`, `Copy image to clipboard`.
  - `Withdraw` Modal: Inaccessible while `Available to withdraw` is `$0.00` (`EV-029`).
- **Empty States:** `"No withdrawals yet — Your Solana withdrawal history will appear here"`, `"No transactions yet — Your transaction history will appear here"`. `Campaigns` tab disabled when 0 campaigns joined.
- **UX Weaknesses:** Disabling `Withdraw` completely prevents new creators from inspecting minimum payout thresholds, supported Solana networks/fees, or saving a payout wallet beforehand (`EV-023`, `EV-029`). No explanation on `/wallet` of what `Reserved Balance` means or when pending funds release.
- **Evidence References:** `EV-003`, `EV-023`, `EV-029`.

---

## PG-06: Connected Accounts (`/account-settings/connected-accounts`)

- **Page ID:** `PG-06`
- **Exact URL:** `https://www.promote.fun/account-settings/connected-accounts`
- **User Role:** Authenticated Creator
- **Access Requirements:** Authentication required.
- **Purpose:** Link and manage creator social media pages across TikTok, Instagram, YouTube, X, and Facebook.
- **Navigation Entry Points:** Home (`Connect an account to get started`, `+`), `/my-campaigns` (`Pages`), Profile Menu `Go to connected accounts`, Settings sub-nav.
- **Displayed Data Fields:** `ALPHA` notice banner, `Platform: All` filter, Table columns: `Account | Followers | Last Updated At | Videos Posted | Total Views | Status | Actions`. Empty state: `"No connected accounts found."`
- **Modal (`Connect Your Account`):**
  - *Step 1:* Select platform (`Instagram`, `TikTok`, `YouTube`, `X (Twitter)`, `Facebook`).
  - *Step 2:* Input `@username` (without `@`) or profile URL (*"Enter your username (the part after @, not your display name), or paste your profile link."*). `Back` & `Connect Account` (disabled until valid text entered).
- **UX & Security Observations:** No social OAuth password is requested (`EV-003`, `EV-022`). Because Step 2 accepts a bare `@username`/URL without bio-code or OAuth proof visible prior to submission, ownership verification either happens post-submit (e.g., bio code) or relies on weak handle matching—a critical trust risk (`EV-022`, `EV-028`).
- **Evidence References:** `EV-003`, `EV-022`.

---

## PG-07: Account Settings (`General`, `Security`, `Preferences`)

- **Page ID:** `PG-07A / 07B / 07C`
- **Exact URLs:** `/account-settings/general`, `/account-settings/security`, `/account-settings/preferences`
- **User Role:** Authenticated Creator
- **Purpose:** Profile customization & XP tracking (`general`), Clerk authentication/2FA/deletion (`security`), and privacy/notification settings (`preferences`).
- **Displayed Data & Actions:**
  - *General:* Avatar (`Change profile picture`), Cover (`Replace cover image`), `Level 1 (0 / 1200 XP)` + silver shield, Earnings snapshot (`Available Balance`, `+0% from last month`, `Lifetime`, `Weekly's`, `Today's`), `Username`, `Bio`, Priority Support (`Telegram Username @username`), `Discard changes` / `Save changes`.
  - *Security:* Embedded Clerk `<UserProfile />` (`Profile`: Emails, Connected Google account; `Security`: Set password, Add passkey, Add 2FA, Active devices) + `Delete account…` (*"7 days to change your mind"*).
  - *Preferences:* `Private Profile` switch (hides profile, blurs avatar, anonymizes username `J***n` across leaderboards & live submissions); `Notifications` radio (`In-app and email`, `In-app only`, `Email only` which hides header bell icon).
- **Evidence References:** `EV-024`, `EV-025`, `EV-026`.

---

## PG-08: Users Directory (`/users`) & Public Profile (`/:username`)

- **Page ID:** `PG-08A / 08B`
- **Exact URLs:** `https://www.promote.fun/users`, `https://www.promote.fun/:username` (inspected: `/king`)
- **User Role:** Public Visitor / Creator
- **Purpose:** Showcase platform scale (`151,699 USERS`, `200.8K PAGES`, `3.4B FOLLOWERS`), discover top creators, and display public creator portfolios.
- **Data Fields (`/users`):** Search (`Search users...`), Sort (`Most Followers`), pagination (25/page), user cards (avatar, username, views, posts, followers).
- **Data Fields (`/:username`):** Avatar, username, `Total Followers`, `Total Pages`, `Level / XP` progress bar, `Bio`, `Total Views`, `Total Posts`, `Joined Campaigns` list (`Launch Date`, `Views`, `Earned`).
- **UX Bug Observed:** Unmatched top-level paths (`/faq`, `/referrals`) match `/:username` and render an empty `Profile | promote.fun` shell instead of a 404 page (`EV-007`, `EV-030`).
- **Evidence References:** `EV-006`, `EV-007`, `EV-030`.

---

## PG-09: Global Leaderboard (`/leaderboard`)

- **Page ID:** `PG-09`
- **Exact URL:** `https://www.promote.fun/leaderboard`
- **User Role:** Public Visitor / Creator
- **Purpose:** Gamify creator performance via global rankings.
- **Controls & Data:** Sort tabs (`Views`, `Followers`, `Paid (lifetime)`), Top 3 Podium (e.g., `#1 king`: 201M views / `$52,592.28` paid / 37 pages; `#2 memes`: 123.8M views / `$67,433.36` paid / 8 pages; `#3 nurse`: 96.7M views / `$13,933.72` paid / 3 pages), paginated `Rankings` table (25/page).
- **Evidence References:** `EV-008`.

---

## PG-10: Blogs (`/blogs`, `/blogs/:slug`) & Legacy Portal (`dashboard.promote.fun`)

- **Page ID:** `PG-10A / 10B / 10C`
- **Exact URLs:** `https://www.promote.fun/blogs`, `/blogs/what-is-clipping`, `https://dashboard.promote.fun/`
- **Purpose:** SEO content & creator education (10 articles powered by Sanity CMS). Older guides link to `dashboard.promote.fun` (*"This is a temporary submission portal, your existing promote.fun login will not work here."*).
- **UX Weakness:** Outdated legacy portal links confuse new users expecting unified navigation.
- **Evidence References:** `EV-014`, `EV-015`.

---

## PG-11: Legal & Brand Onboarding (`/terms-of-service`, `/privacy-policy`, `cal.com/team/promote/discovery`)

- **Page ID:** `PG-11A / 11B / 11C`
- **Purpose:** Legal terms (non-refundable deposits, perpetual brand license, 24h takedown SLA, Delaware arbitration), privacy/GPC/7-day deletion policy, and sales-led brand discovery scheduling.
- **Evidence References:** `EV-016`, `EV-017`, `EV-018`.

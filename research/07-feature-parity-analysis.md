# Deliverable 5: Feature Parity and Gap Analysis

## Summary Matrix

| Functionality | Promote.fun | Our Proposed Platform | Required for Parity | Improvement | Evidence | Priority |
|---|---|---|---|---|---|---|
| Creator Auth (Email + Google + Passkey) | Email/Username, Passkey, Google OAuth via Clerk | Email/Password, Google OAuth, optional Passkey/2FA via Supabase Auth | Yes | Explicit Creator/Brand role onboarding + working `/campaigns` login modal (no abrupt OAuth redirect) | `EV-004`, `EV-009`, `EV-025` | **P0** |
| Creator Dashboard | Summary card, Total/Pending earnings, Views/Submissions 3-pill counts | Actionable dashboard with `Pending → Available` timeline, 7d/30d charts, top clips, matched campaigns | Yes | Answers all 6 creator financial/action questions immediately | `EV-019` | **P0** |
| Campaign Marketplace | Search, sort, platform & niche filters; cards show cover, budget, CPM | Same + remaining budget %, min views, eligibility match badge, Saved tab | Yes | Prevents creators joining ineligible or nearly-empty campaigns | `EV-010`, `EV-012` | **P0** |
| Campaign Detail & Rules | Overview, locked Rules tab, Leaderboard, right rail with View cap tooltip | Transparent pre-join eligibility, min views, per-creator cap, end date; private asset links gated post-join | Yes | Eliminates blind joining | `EV-011`, `EV-012` | **P0** |
| Social Account Linking | 5 platforms via `@username` or URL only (`ALPHA` warning) | OAuth (YouTube, Instagram, TikTok, LinkedIn) storing immutable `platform_account_id` + bio-code fallback | Yes | Eliminates handle-impersonation vulnerability | `EV-022` | **P0** |
| Content Submission | URL submission inside joined campaign (post-join modal gated) | Validated URL + account match + duplicate check + pre-submit checklist + rejection reason & appeal | Yes | Clear validation, rejection transparency, and appeal path | `EV-021`, `EV-028` | **P0** |
| View Tracking Engine | Automated + manual view checks; `Total` vs `payable` views | Multi-platform API workers + append-only snapshots + visible sync timestamps + engagement charts | Yes | Full transparency on when views update and why views are capped/rejected | `EV-011`, `EV-017` | **P0** |
| Wallet & Payouts | Lifetime/Total/Reserved/Available + Solana USDC withdrawals (`Withdraw` disabled at `$0`) | Double-entry integer-minor-unit ledger + INR (UPI/IMPS via RazorpayX) + Global/USDC + visible payout thresholds | Yes | India-first fiat payouts + unlocked payout info preview | `EV-023`, `EV-029` | **P0** |
| Brand Portal & Campaign Wizard | None (Cal.com 15-min call; internal team creates campaigns) | Full self-serve Brand Org Portal, Campaign Wizard, Razorpay/Stripe Funding, Moderation Inbox, Analytics | **No** *(Gap in Promote.fun)* | Unlocks self-serve demand scalability | `EV-016` | **P0** |
| Admin & Fraud Ops | Internal/inaccessible | Dedicated Admin Moderation, Fraud Anomaly Queue, Withdrawal Approval & Ledger Reconciliation | **No** *(Inaccessible)* | Operational safety & financial auditability | `EV-017` | **P0** |
| B2B & LinkedIn Campaigns | Not supported | LinkedIn OAuth (`r_member_postAnalytics`) + verified impression/fixed/hybrid SaaS sponsorships | No | High-CPM B2B vertical expansion beyond entertainment clipping | `EV-010`, `EXT-006` | **P3** |
| Attribution & Conversions | None | Creator UTMs, click redirector, conversion webhooks, eCPM / CAC / ROAS reporting | No | Elevates platform from raw awareness to measurable performance | `EV-011` | **P3** |

---

## Group A — Essential Existing Functionality (Parity Core)
1. **Authentication & Security (`AUTH-001`, `AUTH-002`, `AUTH-004`):** Email/password + Google OAuth, optional passkey/2FA, 7-day soft account deletion with anonymized payout/ban-evasion retention (`EV-004`, `EV-018`, `EV-025`).
2. **Marketplace Discovery & Detail (`CAMPAIGN-001`, `CAMPAIGN-002`, `CAMPAIGN-004`):** Active/Complete campaigns, search/sort/platform/niche filters, `Overview`/`Rules`/`Leaderboard` tabs, budget utilization bar, CPM, per-creator payout caps, and `My Campaigns` membership & status tracking (`EV-010`, `EV-011`, `EV-021`).
3. **Multi-Page Creator Operations (`CREATOR-004`, `SUBMISSION-001`, `TRACKING-001`):** Linking multiple social pages, submitting post URLs under a selected page, tracking `Pending`/`Approved`/`Denied` submissions and `Total` vs `payable` views (`EV-007`, `EV-011`, `EV-022`).
4. **Wallet, Payouts & Social Proof (`WALLET-001`, `WALLET-003`, `GAMIF-001`, `CREATOR-005`):** Balance breakdown (`Pending`, `Reserved`, `Available`, `Lifetime`), transaction & payout history, `Private Profile` anonymization (`J***n`), global/campaign leaderboards, and `Revenue Card` sharing (`EV-008`, `EV-013`, `EV-023`, `EV-026`).

## Group B — Existing Functionality That Needs Improvement
1. **Social Ownership Verification (`CREATOR-003`):** Upgrade from editable `@username`/URL entry (`EV-022`) to official OAuth (`YouTube`, `Instagram`, `TikTok`) capturing immutable platform IDs, with cryptographic bio-code verification as fallback.
2. **Pre-Join Campaign Transparency (`CAMPAIGN-003`):** Stop locking follower/geo/cap rules behind `Join Campaign` (`EV-012`); display full eligibility, min views, per-creator cap, and end date upfront, gating only downloadable brand assets.
3. **Creator Dashboard & Analytics (`CREATOR-002`, `TRACKING-003`):** Add time-series view/earnings charts, per-clip performance breakdown, sync timestamps, and pending-release countdowns (`EV-019`).
4. **Broken Edge Flows (`PG-02`, `PG-05`, `PG-08`):** Replace abrupt Google OAuth redirect on `/campaigns` with the Login modal (`EV-009`), add a proper 404 page instead of rendering empty `/:username` profiles for `/faq` (`EV-007`), and show payout minimums/wallet setup even when balance is `$0.00` (`EV-029`).
5. **Dual-Rail Payouts (`PAYMENT-002`):** Expand beyond Solana USDC (`EV-023`) to support **INR UPI/IMPS/NEFT (RazorpayX)** for Indian creators alongside international/crypto rails.

## Group C — Entirely New Functionality (Strategic Differentiation)
1. **Self-Serve Brand & Advertiser Portal (`BRAND-001`–`BRAND-004`, `PAYMENT-001`):** Multi-member workspaces, self-serve campaign wizard, compliant escrow/split funding (Razorpay Route / Stripe), clip moderation inbox with reason codes, and brand ROI dashboards.
2. **Flexible & Hybrid Reward Models (`BRAND-006`):** Support CPM + minimum base fee, fixed fee per approved post, milestone bonuses, and qualified click/conversion incentives.
3. **Pre-Publication Draft Approval (`SUBMISSION-002`):** Allow brands on high-trust/B2B campaigns to review drafts before public posting.
4. **Beyond Short-Form Video & B2B LinkedIn (`BRAND-006`):** Support LinkedIn posts/carousels/videos, X threads, and newsletter sponsorships using verified `r_member_postAnalytics` (`IMPRESSION` / `MEMBERS_REACHED`) where OAuth is granted (`EXT-006`).
5. **Attribution, GST & India-First Compliance (`TRACKING-004`, `PAYMENT-003`):** Creator-unique UTM links, conversion webhooks, GST invoicing, and KYC/PAN/TDS automation.

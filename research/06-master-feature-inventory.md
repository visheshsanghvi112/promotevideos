# Deliverable 4: Master Feature Inventory

**Essentiality Legend:**
- **P0 — Essential:** Required for the core two-sided marketplace to function.
- **P1 — Important:** Required for a reliable, trustworthy, and competitive launch.
- **P2 — Enhancement:** Improves retention, discovery, or conversion post-launch.
- **P3 — Future Opportunity:** Strategic expansion (B2B/LinkedIn, AI, attribution).

---

## Complete Feature Matrix

| Feature ID | Module | Feature | Description | User Role | Observed in Promote.fun | Essentiality | Dependencies | Complexity | Recommendation |
|---|---|---|---|---|---|---|---|---|---|
| `AUTH-001` | Auth | Email/Password & Google OAuth | Unified signup/login with email verification and Google OAuth | Creator, Brand | Yes (`EV-004`) | **P0** | Auth provider | Low | Retain and improve |
| `AUTH-002` | Auth | Passkeys & 2FA (MFA) | WebAuthn passkeys, TOTP 2FA, active session management | Creator, Brand, Admin | Yes (`EV-025`) | **P1** | Auth provider | Low | Retain |
| `AUTH-003` | Auth | Role Selection & Multi-Role Switching | Explicit Creator / Brand onboarding & workspace switcher | Creator, Brand | No (`EV-004`, `EV-016`) | **P0** | RBAC / Org model | Medium | Introduce as a new feature |
| `AUTH-004` | Auth | Self-Serve Soft Account Deletion | 7-day grace period deletion preserving anonymized audit/payout logs | Creator, Brand | Yes (`EV-018`, `EV-025`) | **P1** | Auth, Ledger retention | Medium | Retain |
| `CREATOR-001` | Creator | Creator Profile & Public Portfolio | Customizable avatar, cover, bio, username, joined campaign history | Creator | Yes (`EV-007`, `EV-024`) | **P1** | Storage, Auth | Low | Retain and improve |
| `CREATOR-002` | Creator | Creator Home Dashboard | Earnings, pending balance, views, submissions, action alerts, time-series chart | Creator | Yes (`EV-019`) | **P0** | Ledger, Tracking | Medium | Retain and improve |
| `CREATOR-003` | Creator | Social Account Linking (OAuth + Bio Fallback) | Connect TikTok, Instagram, YouTube, X with immutable account ID verification | Creator | Partial (`EV-022` handle-only) | **P0** | Social APIs, Auth | High | Redesign |
| `CREATOR-004` | Creator | Multi-Page Portfolio Management | Manage multiple theme pages/channels with per-page approval rates & stats | Creator | Yes (`EV-007`, `EV-022`) | **P0** | `CREATOR-003` | Medium | Retain and improve |
| `CREATOR-005` | Creator | Privacy Anonymization (`Private Profile`) | Mask username (`J***n`) & blur avatar on public leaderboards/feeds | Creator | Yes (`EV-026`) | **P2** | `CREATOR-001` | Low | Retain |
| `CREATOR-006` | Creator | Priority Support Contact (Telegram/WhatsApp) | Optional messaging handle for urgent campaign/payout resolution | Creator | Yes (`EV-024`) | **P2** | Profile schema | Low | Retain |
| `CREATOR-007` | Creator | Personalized Campaign Recommendations & Earnings Estimator | Match campaigns to creator's verified niches/followers/geo + estimate payout | Creator | No | **P2** | `CREATOR-003`, `CAMPAIGN-001` | Medium | Introduce as a new feature |
| `CAMPAIGN-001` | Campaign | Campaign Marketplace & Multi-Faceted Filtering | Search, sort (CPM/budget/newest), filter by platform, niche, remaining budget, eligibility | Creator | Yes (`EV-010`) | **P0** | Campaign DB | Medium | Retain and improve |
| `CAMPAIGN-002` | Campaign | Campaign Detail Page (`Overview`, `Rules`, `Leaderboard`) | Brief, CPM, budget progress bar, caps, min views, asset pack, live submissions | Visitor, Creator | Yes (`EV-011`, `EV-012`) | **P0** | `CAMPAIGN-001`, Storage | Medium | Retain and improve |
| `CAMPAIGN-003` | Campaign | Pre-Join Eligibility Transparency | Show min followers, geo tiers, min views, and per-creator cap *before* joining | Creator | No (`EV-012` locks Rules) | **P1** | `CAMPAIGN-002` | Low | Redesign |
| `CAMPAIGN-004` | Campaign | Campaign Participation & Membership Flow | Join campaign (instant or brand-approved), view membership status on `My Campaigns` | Creator | Yes (`EV-021`) | **P0** | `CAMPAIGN-002`, `CREATOR-003` | Medium | Retain and improve |
| `CAMPAIGN-005` | Campaign | Private / Invite-Only Campaigns | Unlisted campaigns accessible via invite link or creator shortlist | Brand, Creator | No | **P2** | `CAMPAIGN-001`, `BRAND-001` | Medium | Introduce as a new feature |
| `CAMPAIGN-006` | Campaign | Bookmark / Save Campaigns | Save campaigns to revisit later | Creator | No | **P2** | `CAMPAIGN-001` | Low | Introduce as a new feature |
| `SUBMISSION-001` | Submission | Content Submission Workflow | Select campaign, connected page, post URL, disclosures; validate ownership & duplicates | Creator | Gated (`EV-028`) | **P0** | `CAMPAIGN-004`, `CREATOR-003` | High | Retain and improve |
| `SUBMISSION-002` | Submission | Pre-Publication Draft Approval | Optional brand review of video draft/copy before public posting | Creator, Brand | No | **P2** | Storage, `SUBMISSION-001` | Medium | Introduce as a new feature |
| `SUBMISSION-003` | Submission | Rejection Reasons, Resubmission & Appeals | Clear rejection reason codes, edit/resubmit flow, dispute ticket | Creator, Brand | Partial (`EV-011` Denied count only) | **P1** | `SUBMISSION-001` | Medium | Introduce as a new feature |
| `TRACKING-001` | Tracking | Automated Multi-Platform View/Engagement Sync | Background workers polling YouTube, Instagram, TikTok (and authorized LinkedIn) APIs | System | Yes (`EV-011`, `EV-017`) | **P0** | Job Queue, Social APIs | High | Redesign |
| `TRACKING-002` | Tracking | Immutable View Snapshots & Sync Timestamps | Append-only view/like/comment/share snapshots with last-synced indicator | Creator, Brand | Partial (`EV-011`, `EV-022`) | **P0** | `TRACKING-001` | Medium | Retain and improve |
| `TRACKING-003` | Tracking | Time-Series Performance Charts | Daily/hourly views & earnings charts per creator, campaign, and clip | Creator, Brand | No (`EV-019`) | **P1** | `TRACKING-002` | Medium | Introduce as a new feature |
| `TRACKING-004` | Tracking | Unique Tracking Links, UTMs & Conversion Webhooks | Creator-level click attribution and brand conversion webhooks (ROAS/CAC) | Brand, Creator | No | **P3** | Redirector, Webhooks | High | Introduce as a new feature |
| `WALLET-001` | Wallet | Double-Entry Creator Wallet & Balance States | Separate `Pending`, `Reserved`, `Available`, `Withdrawn`, `Lifetime` balances in minor units | Creator | Yes (`EV-023`) | **P0** | Ledger Engine | High | Redesign |
| `WALLET-002` | Wallet | Cumulative CPM Accrual & Budget Allocation Engine | Atomic `floor(eligible_views * cpm / 1000)` delta accrual respecting caps & pool | System | Partial (`EV-011` caps) | **P0** | `TRACKING-002`, `WALLET-001` | High | Redesign |
| `WALLET-003` | Wallet | Transaction & Withdrawal History Ledger | Filterable audit trail of accruals, releases, fees, adjustments, payouts | Creator | Yes (`EV-023`) | **P0** | `WALLET-001` | Medium | Retain and improve |
| `WALLET-004` | Wallet | Shareable Revenue Card Generator | Export `16:9` / `9:16` earnings cards for social proof | Creator | Yes (`EV-023`) | **P2** | `WALLET-001` | Low | Retain |
| `PAYMENT-001` | Payment | Self-Serve Brand Campaign Funding & Escrow | Fund campaign budget + platform fee via Razorpay / Stripe / Bank / USDC with webhooks | Brand | No (`EV-016`) | **P0** | Payment Gateway, Ledger | High | Introduce as a new feature |
| `PAYMENT-002` | Payment | Creator Withdrawals (INR UPI/Bank + Global/USDC) | Multi-rail payout requests with KYC/PAN checks, min limits, fee preview | Creator | Partial (Solana USDC only `EV-023`) | **P0** | RazorpayX / Payout provider, `WALLET-001` | High | Retain and improve |
| `PAYMENT-003` | Payment | GST Invoicing & Tax (TDS) Compliance | Automated GST invoices for Indian brands and TDS/1099 tracking | Brand, Creator, Admin | No | **P1** | `PAYMENT-001`, `PAYMENT-002` | High | Introduce as a new feature |
| `BRAND-001` | Brand | Organization Setup & Team Management | Brand workspace with multi-user RBAC (`Owner`, `Manager`, `Reviewer`, `Finance`) | Brand | No (`EV-016`) | **P0** | `AUTH-003` | Medium | Introduce as a new feature |
| `BRAND-002` | Brand | Self-Serve Campaign Creation Wizard | Step-by-step wizard: config, rules, asset upload/links, budget/CPM/caps, funding | Brand | No (`EV-016`) | **P0** | `BRAND-001`, `PAYMENT-001` | High | Introduce as a new feature |
| `BRAND-003` | Brand | Submission Moderation Inbox | Review pending clips, approve/reject with reason codes, flag fraud, bulk actions | Brand | No (`EV-016`) | **P0** | `SUBMISSION-001`, `BRAND-001` | Medium | Introduce as a new feature |
| `BRAND-004` | Brand | Brand Analytics, Budget & Campaign Controls | Spend, eCPM, views, top creators, CSV export, pause/extend/top-up campaign | Brand | No (`EV-016`) | **P1** | `TRACKING-002`, `BRAND-002` | Medium | Introduce as a new feature |
| `BRAND-005` | Brand | Creator Discovery & Shortlisting | Search verified creators by niche, geo, follower tier, approval rate & invite | Brand | Partial (`/users` public `EV-006`) | **P2** | `CREATOR-001`, `CAMPAIGN-005` | Medium | Introduce as a new feature |
| `BRAND-006` | Brand | Hybrid & Non-CPM Reward Models | Fixed per post, CPM, CPA/click, LinkedIn B2B post/carousel sponsorships | Brand | No | **P3** | `WALLET-002`, `TRACKING-004` | High | Introduce as a new feature |
| `ADMIN-001` | Admin | Operational Moderation & Fraud Queue | Review flagged submissions, anomalous view spikes, disputed rejections, high-risk accounts | Admin | Unknown (`Inaccessible`) | **P0** | `FRAUD-001`, `SUBMISSION-001` | High | Introduce as a new feature |
| `ADMIN-002` | Admin | Payout Approval & Financial Reconciliation | Approve high-value/flagged withdrawals, reconcile gateway webhooks vs internal ledger | Admin | Unknown (`Inaccessible`) | **P0** | `PAYMENT-002`, `WALLET-001` | High | Introduce as a new feature |
| `ADMIN-003` | Admin | Campaign Approval & Platform Config | Approve newly funded campaigns (brand safety), adjust fee/hold policies, audit logs | Admin | Unknown (`Inaccessible`) | **P1** | `BRAND-002` | Medium | Introduce as a new feature |
| `FRAUD-001` | Fraud | Duplicate URL & Content Hash Detection | Block duplicate video URLs across submissions/campaigns; track repost reuse | System | Partial (ToS `EV-017`) | **P0** | `SUBMISSION-001` | Medium | Introduce as a new feature |
| `FRAUD-002` | Fraud | Engagement Anomaly & Spike Scoring | Flag suspicious view-velocity or engagement outliers to human review (never auto-ban blindly) | System, Admin | Partial (ToS `EV-017`) | **P1** | `TRACKING-002`, `ADMIN-001` | High | Introduce as a new feature |
| `FRAUD-003` | Fraud | Configurable Payout Holding Period | Hold accrued earnings $N$ days post-campaign/approval before `Available` release | System | Partial (`EV-003` post-campaign) | **P0** | `WALLET-001` | Medium | Retain and improve |
| `GAMIF-001` | Gamification | Global & Campaign Leaderboards | Ranked creator podiums & tables by Views, Followers, Earned | Visitor, Creator | Yes (`EV-008`, `EV-013`) | **P2** | `TRACKING-002` | Low | Retain |
| `GAMIF-002` | Gamification | Creator XP, Levels & Reputation Score | Replace opaque `XP` with actionable reputation (Approval Rate, On-Time Delivery, Views) | Creator, Brand | Partial (`EV-007` XP only) | **P2** | `SUBMISSION-001` | Low | Redesign |
| `NOTIF-001` | Notifications | In-App & Email Notifications + Preferences | Alerts for submission status, campaign budget low, payout release, withdrawal status | Creator, Brand | Yes (`EV-020`, `EV-026`) | **P1** | Email provider, DB | Medium | Retain and improve |
| `CONTENT-001` | Content | Blog / Creator Education & Help Center | SEO guides, interactive FAQ, and payout/tracking transparency docs | Visitor, Creator | Partial (`/blogs` `EV-014`; no `/faq`) | **P2** | CMS / MDX | Low | Retain and improve |

---

## Why Each P0 Feature Is Essential
- **`AUTH-001`, `AUTH-003`:** Secure identity and strict separation between Creator accounts and Brand organizations prevent privilege leaks and enable self-serve demand.
- **`CREATOR-002`, `CREATOR-003`, `CREATOR-004`:** Creators must prove legitimate ownership of their social pages (using immutable platform IDs, not just editable usernames) and manage multi-page portfolios from one dashboard.
- **`CAMPAIGN-001`, `CAMPAIGN-002`, `CAMPAIGN-004`:** Marketplace discovery, transparent payout/cap/rule presentation, and campaign participation are the core supply-side loop.
- **`SUBMISSION-001`:** Validated post submission binds a specific clip URL to an approved social account and campaign.
- **`TRACKING-001`, `TRACKING-002`:** Reliable, auditable view snapshots are the sole input that converts organic reach into payable earnings.
- **`WALLET-001`, `WALLET-002`, `WALLET-003`, `FRAUD-003`:** An atomic, double-entry ledger with cumulative delta accrual and holding periods ensures two creators racing a depleting campaign budget can never overdraw escrow or create phantom money.
- **`PAYMENT-001`, `PAYMENT-002`:** The marketplace cannot function independently of manual sales calls without compliant brand funding and reliable creator withdrawals (including India-first UPI/IMPS/RazorpayX and global rails).
- **`BRAND-001`, `BRAND-002`, `BRAND-003`:** Self-serve brand campaign creation, funding, and clip moderation eliminate Promote.fun's biggest scaling bottleneck.
- **`ADMIN-001`, `ADMIN-002`, `FRAUD-001`:** Every performance-based payout marketplace faces duplicate/bot abuse and payout edge cases; human-in-the-loop fraud queues and ledger reconciliation are mandatory from day one.

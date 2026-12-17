# Deliverable 12: Dependency-Aware Development Roadmap

> **Current Gate:** We are at **Milestone 0**. Zero application code, database migrations, or dependencies will be created until you explicitly approve the research findings and open decisions.

## Milestone 0 — Research & Product Definition *(Current Phase)*
- Complete Promote.fun public + authenticated audit (`70.0%` full / `90.0%` partial route coverage).
- Complete competitor, API, and India compliance research.
- Approve Decision Register (`22-open-questions.md`), PRD (`19-product-requirements.md`), and Architecture (`17-proposed-architecture.md`).
- **Critical Early Lead-Time Action (Post-Approval):** Immediately initiate **Meta (Instagram Graph)**, **TikTok Display API**, and **Razorpay Route / KYB** app reviews alongside Milestone 1, as external compliance reviews take 2–6 weeks.

## Milestone 1 — Application Foundation
- Initialize local Next.js v16 + TypeScript + Tailwind v4 + `shadcn/ui` modular monolith (`src/modules/*`).
- Provision Supabase PostgreSQL + Auth + RLS policies + Cloudflare R2 presigned asset bucket.
- Implement Apple-inspired Design System tokens (Light/Dark, tabular numbers, `⌘K` command bar, responsive shells).
- Implement explicit Creator vs. Brand workspace onboarding & RBAC (`AUTH-001`–`AUTH-004`).

## Milestone 2 — Core Marketplace & Self-Serve Brand Portal
- Build Brand Organization setup, team invites, and Campaign Creation Wizard (`BRAND-001`, `BRAND-002`).
- Build Campaign Discovery Marketplace (search, sort, platform/niche/remaining-budget/eligibility filters) and transparent Campaign Detail (`CAMPAIGN-001`–`CAMPAIGN-004`).
- Build Social Account Linking via YouTube/IG/TikTok OAuth (`platform_account_id` uniqueness) + bio-code fallback (`CREATOR-003`, `CREATOR-004`).
- Build Content Submission workflow with canonical URL validation & duplicate blocking + Brand Moderation Inbox (`SUBMISSION-001`, `SUBMISSION-003`, `BRAND-003`).

## Milestone 3 — Tracking & Double-Entry Financial Engine
- Deploy Trigger.dev / Inngest adaptive view-sync workers (`TRACKING-001`, `TRACKING-002`) + Upstash Redis rate-limit coordination.
- Build PostgreSQL double-entry ledger (`ledger_transactions`, `ledger_entries`, `wallet_accounts`) with `BIGINT` minor units and deterministic row-locking (`WALLET-001`).
- Implement cumulative CPM accrual engine (`floor(views * cpm / 1000)`), caps, minimum thresholds, and `Pending → Reserved → Available` hold-release jobs (`WALLET-002`, `FRAUD-003`).
- Build Creator Home charts (`TRACKING-003`), `My Campaigns`, and `/wallet` ledger views (`WALLET-003`).

## Milestone 4 — Payments, Compliance, Fraud & Administration
- Integrate Brand Campaign Funding checkout (Razorpay Route / Stripe) with idempotent HMAC webhooks & GST invoicing (`PAYMENT-001`, `PAYMENT-003`).
- Integrate Creator Withdrawals (RazorpayX UPI/IMPS + optional USDC rail) with PAN/KYC checks and unlocked payout-preview UI (`PAYMENT-002`).
- Build Admin Portal: Fraud Anomaly Queue (`FRAUD-002`), Withdrawal Approval (`ADMIN-002`), Dispute Resolution, Clawbacks, Daily Reconciliation cron, and Audit Logs (`ADMIN-001`, `ADMIN-003`).

## Milestone 5 — Production Readiness & Financial Concurrency QA
- Write financial concurrency tests (100 simultaneous view accruals racing 1 depleting budget; duplicate/out-of-order webhooks; concurrent withdrawals; timeout reconciliation).
- Security & RLS audit, WCAG 2.1 AA accessibility check, mobile viewport QA, Sentry/OpenTelemetry alerting, and automated Postgres backups.

## Milestone 6 — Product Differentiation & Expansion
- **LinkedIn & B2B Marketplace:** `r_member_postAnalytics` OAuth + fixed/hybrid/impression SaaS campaigns.
- **Attribution & Analytics:** Unique creator tracking links, UTM redirector, webhook conversion/ROAS reporting (`TRACKING-004`).
- **Creator & Brand Power Tools:** Pre-publish draft approval (`SUBMISSION-002`), creator discovery/invitations (`BRAND-005`), personalized campaign match & earnings estimator (`CREATOR-007`), `Revenue Card` sharing (`WALLET-004`), and AI-assisted hooks/checklists.

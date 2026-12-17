# Deliverable 9: Proposed System Architecture

## 1. Architectural Strategy: Modular Monolith First
We reject both Promote.fun's non-ACID BaaS-only architecture (for financial operations) and premature microservices. We propose a **well-structured Modular Monolith** in Next.js (App Router, TypeScript) backed by **PostgreSQL (Supabase)** with strict domain module boundaries (`src/modules/*`) and **dedicated durable background workers** (`Trigger.dev` / `Inngest`) for social API polling, webhook retries, and reconciliation.

### High-Level Architecture Diagram

```mermaid
flowchart TB
    subgraph Clients["Clients (Responsive Web)"]
        CR["Creator App (Discovery, Submissions, Wallet)"]
        BR["Brand Portal (Wizard, Moderation, Analytics)"]
        AD["Admin Console (Fraud, Reconciliation, Payouts)"]
    end

    subgraph Edge["Edge & App Tier (Vercel / Next.js v16 App Router)"]
        MW["Auth & RBAC Middleware"]
        UI["RSC + Client Views (shadcn/ui, Tailwind v4)"]
        API["Route Handlers & Server Actions (Zod Validated)"]
        WH["Signed Webhook Endpoints (Razorpay, Stripe, Auth)"]
    end

    subgraph Domains["Modular Monolith Domain Services"]
        D_AUTH["Auth & Org RBAC"]
        D_CAMP["Campaigns & Participation"]
        D_SUB["Submissions & Moderation"]
        D_LED["Financial Ledger Engine (ACID + Double-Entry)"]
        D_FRAUD["Risk Scoring & Audit Logs"]
    end

    subgraph Data["Data & Object Storage"]
        PG[("PostgreSQL (Supabase) + RLS + Advisory/Row Locks")]
        RD[("Upstash Redis (Rate Limits, Idempotency Cache)")]
        R2[("Cloudflare R2 (Presigned Media, Brand Packs, Cards)")]
    end

    subgraph Workers["Background Jobs (Trigger.dev / BullMQ)"]
        W_SYNC["Adaptive View Sync Workers"]
        W_REL["Hold Release & Reconciliation Cron"]
        W_PAY["Idempotent Payout Dispatcher"]
    end

    subgraph External["External Providers"]
        SOC["YouTube v3, IG Graph, TikTok Display, LinkedIn APIs"]
        PAY["Razorpay Route / RazorpayX / Stripe / Payout Rails"]
        OBS["Sentry + OpenTelemetry + PostHog + Resend"]
    end

    Clients --> MW --> UI
    Clients --> API
    PAY --> WH
    UI --> Domains
    API --> Domains
    WH --> D_LED
    Domains --> PG
    Domains --> RD
    Domains --> R2
    W_SYNC --> SOC
    W_SYNC --> D_SUB
    W_SYNC --> D_LED
    W_REL --> D_LED
    W_PAY --> PAY
    W_PAY --> D_LED
    Edge --> OBS
    Workers --> OBS
```

---

## 2. Domain Module Boundaries
1. **`auth-identity`:** User sessions, Google/Email/Passkey auth, Creator vs. Brand org switching, RBAC guards.
2. **`creator-profiles`:** Public portfolios, XP/reputation, privacy anonymization (`Private Profile`), notification preferences.
3. **`social-integrations`:** OAuth token vault (encrypted at rest), immutable `platform_account_id` binding, bio-code verification fallback, token refresh.
4. **`campaigns`:** Campaign wizard drafts, rules, eligibility evaluator, asset manifest, status lifecycle.
5. **`submissions`:** Post URL canonicalization, duplicate check, draft review, brand moderation inbox, appeals.
6. **`tracking-analytics`:** Adaptive view sync scheduler, immutable `view_snapshots`, engagement metrics, UTM click/conversion tracker.
7. **`financial-ledger`:** Integer-minor-unit double-entry accounts, cumulative CPM delta calculator, atomic row-locking, hold releases.
8. **`payments-payouts`:** Brand checkout (Razorpay Route / Stripe), GST invoice generator, creator withdrawal dispatcher (RazorpayX UPI/IMPS + optional USDC), webhook verifier.
9. **`fraud-trust`:** Velocity/engagement anomaly scorer, duplicate detection, human review queue, clawbacks, immutable `audit_logs`.
10. **`notifications-support`:** In-app inbox, Resend transactional emails, support/dispute tickets.

---

## 3. Critical Evaluation of Technology Stack Preferences

| Layer | Preferred Option | Alternatives Considered | Suitability & Critical Evaluation | Complexity / Cost / Security / Scale |
|---|---|---|---|---|
| **Frontend** | **Next.js v16 (App Router) + React 19 + TS + Tailwind v4 + shadcn/ui + Motion + Lucide** (`EXT-010`) | React + Vite + TanStack Router (Promote.fun's stack) | **Suitable.** Server Components deliver fast SEO on `/campaigns/:slug`, `/users`, `/blogs`, and `/leaderboard` while keeping interactive portals crisp. *Watchout:* Ensure clean separation between public SEO pages and authenticated portals; use `Sonner` + Recharts/Tremor. | Low-Med complexity; $0 OSS; strong TypeScript safety; scales seamlessly on Vercel/Node. |
| **Backend API** | **Next.js Route Handlers + Server Actions** | Dedicated Node.js (Fastify/NestJS) or FastAPI | **Suitable for Phase 1–2**, *with one strict boundary:* **Never** run long-running social API polling or financial reconciliation inside Next.js serverless request/response paths (timeout risk). Offload async work to dedicated workers; extract FastAPI/Go worker later only if heavy ML/video hashing emerges. | Low initial ops overhead; scales horizontally via serverless; **critical rule:** enforce Zod + auth + DB transactions server-side only. |
| **Database & Auth** | **Supabase (PostgreSQL + Supabase Auth + RLS + ACID Transactions)** | Firebase/Firestore, Convex, Self-hosted Postgres + Clerk | **PostgreSQL is strongly superior** to Firestore/Convex for double-entry ledgers, `SELECT ... FOR UPDATE` row locking, and `CHECK` constraints. **Critical nuance on Supabase Auth vs Clerk:** Supabase Auth saves ~$25+/mo+MAU fees vs Clerk at 10k–100k users (`EXT-009`), *however* Clerk provides turnkey Passkeys + `<UserProfile />` UI out of the box (`EV-025`). Also, **never rely solely on PostgREST/browser Supabase client for financial writes**—route all financial mutations through trusted server-side DB transactions (`service_role` / Drizzle / Postgres pool). | Low-Med complexity; $25/mo Pro (`EXT-009`); RLS enforces tenant isolation at DB layer; scales to 100k+ creators with proper indexing & partitioning. |
| **Object Storage** | **Cloudflare R2** | Supabase Storage, AWS S3 | **Strongly prefer Cloudflare R2 over Supabase Storage** (`EXT-009`). R2 charges **$0 egress** (`$0.015/GB-mo`), whereas Supabase Pro caps egress at 250 GB before overages. **Store only brand asset packs, thumbnails, avatars, and generated revenue cards—never host creator clips** (clips live on TikTok/IG/YouTube!). | Low complexity; ultra-low cost even at viral brand-pack download scale; private buckets via presigned URLs. |
| **Payments (India-First + Global)** | **Razorpay Route / Orders + RazorpayX Payouts** (+ Stripe / USDC optional) | Manual admin bank transfers, Stripe-only | **Critical regulatory finding (`EXT-008`):** Standard payment gateways do **not** allow unlicensed marketplaces to collect and pool third-party funds indefinitely in a regular current account (RBI PA rules). Use **Razorpay Route** (compliant escrow/split architecture with sub-merchant KYC) or verify exact PA/escrow structuring with fintech counsel before automated payouts; use **RazorpayX** for automated UPI/IMPS disbursements with PAN/KYC verification. | High compliance rigor; ~2% gateway + payout rail fees; HMAC webhook verification + idempotency mandatory. |
| **Background Jobs** | **Trigger.dev (v3) or Inngest** + **Upstash Redis** | Vercel Cron alone, Self-hosted BullMQ | **Vercel Cron alone is insufficient** (no per-job retries, concurrency limits, or durable backoff for 50k+ social syncs). **Trigger.dev / Inngest** give durable step retries, concurrency throttling, and zero DevOps up to growth scale; move to self-hosted **BullMQ on DigitalOcean/Railway** when monthly invocations exceed ~$200–$300/mo. | Low-Med complexity; $0–$50/mo initially (`EXT-009`); easy rate-limit coordination via Upstash Redis. |
| **Deployment** | **Vercel (Web/API) + Trigger.dev (Workers) + Supabase (DB)** | Railway / DigitalOcean App Platform | **Suitable** for rapid velocity and zero-downtime previews. Keep database pooler (`Supavisor`) configured for serverless connection limits. | Low ops; predictable scaling; exit path to containerized Node on DO/Fly.io if Vercel FDT egress spikes. |

---

## 4. Architecture Decisions Table (`Solves / Worsens / Change It When…`)

| Decision | Solves | Worsens | Change It When… |
|---|---|---|---|
| **Modular Monolith (Next.js) + Postgres** | Fast feature delivery, atomic cross-domain transactions (campaign + ledger), zero distributed-TX tax | Coupled deploys across Creator, Brand, and Admin UIs | Engineering team > 12–15 devs needing independent release trains, or worker CPU saturates web tier |
| **PostgreSQL Double-Entry Ledger vs. Balance Column** | Zero silent rounding drift, full financial auditability, reconciles daily to paise/cents | Higher schema & write amplification (2+ rows per financial event) | Never abandon double-entry; archive/partition `ledger_entries` yearly when table > 500M rows |
| **Cloudflare R2 + External Clip Links (No Clip Hosting)** | Avoids massive video transcoding & bandwidth bills; $0 egress on brand packs | Depends on external social URLs remaining live (mitigated by holding windows) | Only add R2 temporary draft storage if Pre-Publication Draft Approval (`SUBMISSION-002`) launches for paying brands |
| **Trigger.dev / Inngest vs. Vercel Cron** | Survives rate limits, long batch loops, and social API outages with DLQ & backoff | Adds external SaaS dependency and per-run cost at very high volume | Monthly background job spend exceeds **$250/mo** (~10M+ syncs/mo) → migrate worker to BullMQ on dedicated container |
| **Server-Side Financial Mutations Only (No Browser Direct Writes)** | Prevents client tampering, enforces deterministic lock order, isolates secrets | Extra API hop vs direct Supabase client queries | Never change for financial paths; keep direct RLS reads only for non-sensitive public/read views if desired |

**Weakest Point of This Design:** External social platform API gating & volatility (specifically **TikTok Display API** requiring per-creator OAuth + App Audit, **Instagram** requiring Business/Creator accounts + Meta App Review, and **X API** pricing out scalable impression reads at `$42k+/mo` Enterprise) (`EXT-004`, `EXT-005`, `EXT-007`). **Mitigation:** Launch first with **YouTube Shorts + Instagram Reels + TikTok** via early App Reviews and clear creator onboarding guides; defer X CPM and launch LinkedIn initially with fixed/click models until `r_member_postAnalytics` partner approval is secured.

# Deliverable 10: Operating Costs & Scalability Analysis

> Estimates grounded in official provider pricing verified **December 17, 2026** (`EXT-003`–`EXT-009`).

## 1. Key Modeling Assumptions
- **Submission Volume:** Average **5 active tracked clips per active creator** (`100 → 500`, `1k → 5k`, `10k → 50k`, `100k → 500k` submissions).
- **Adaptive Sync Cadence:** Average **3 syncs/clip/day** across Hot (`1–2h`), Warm (`6–12h`), and Cool (`24–48h`) tiers (~90 syncs/clip/month).
- **Media Policy:** Creators host videos natively on YouTube/IG/TikTok; R2 stores only avatars, campaign covers, brand asset packs (~50 MB/campaign), and generated revenue cards.
- **Note on Payment Fees:** Gateway MDR (~2% Razorpay / ~2.9% Stripe) and payout fees (₹2–₹10 IMPS/UPI or negligible Solana gas) scale with **GMV** and are passed through or covered inside the brand platform fee—listed separately below from fixed SaaS/infra overhead.

---

## 2. Four-Stage Cost & Load Forecast

| Stage | Creators | Active Submissions | Monthly Sync API Calls | Database Load (Writes/Day + Size) | Est. Monthly Infra Cost (Excl. GMV % Fees) |
|---|---:|---:|---:|---|---|
| **Prototype** | **100** | ~500 | ~45,000 | ~2,000 writes/day (`< 1 GB`) | **$45 – $65 / mo** |
| **Early Launch** | **1,000** | ~5,000 | ~450,000 | ~20,000 writes/day (`~2–5 GB`) | **$120 – $190 / mo** |
| **Growth** | **10,000** | ~50,000 | ~4.5M | ~200,000 writes/day (`~30–60 GB`) | **$650 – $1,250 / mo** |
| **Large Scale** | **100,000** | ~500,000 | ~45M | ~2M writes/day (`~300–600 GB`) | **$3,500 – $7,000+ / mo** |

---

## 3. Line-Item Breakdown by Stage (USD / Month)

| Cost Component | Prototype (100) | Early Launch (1k) | Growth (10k) | Large Scale (100k) | Provider / Basis (`EXT-009`) |
|---|---|---|---|---|---|
| **App Hosting & Edge** | $20 | $20–$40 | $100–$250 | $500–$1,200 | Vercel Pro ($20/seat incl. 1 TB FDT; +$0.15/GB egress overage) |
| **PostgreSQL & Auth** | $25 | $25–$50 | $150–$400 | $800–$2,000+ | Supabase Pro ($25/mo, 8 GB, 100k MAU) → Compute add-ons / Dedicated Postgres / Team ($599+) |
| **Object Storage (R2)** | $0–$2 | $2–$5 | $15–$30 | $80–$150 | Cloudflare R2 ($0.015/GB-mo, **$0 egress**) |
| **Background Workers** | $0 | $10–$50 | $150–$300 | $600–$1,200 | Trigger.dev ($0–$50/mo) → Self-hosted BullMQ on dedicated DO/Fly nodes at 100k scale |
| **Redis / Rate Limiting** | $0 | $10 | $40–$80 | $150–$300 | Upstash Redis ($0.20/100k cmds or fixed $10+) |
| **Social Media APIs** | $0 | $0 | $0–$100 | $0–$500 | YouTube/IG/TikTok/LinkedIn APIs are **$0** (`EXT-003`–`006`); *excludes X Enterprise ($42k/mo)* |
| **Transactional Email** | $0 | $20 | $50–$100 | $200–$400 | Resend / Postmark |
| **Monitoring & Errors** | $0 | $26 | $80–$150 | $300–$600 | Sentry + Axiom / BetterStack |
| **Ops / Fraud Moderation** | Founder-led | Part-time (~0.5 FTE) | 1–2 Ops Reviewers | Dedicated Trust & Finance Team | Human review labor (scales with submission disputes, not raw views) |

---

## 4. What Becomes Expensive First & How to Optimize
1. **Background Worker Invocations & DB Writes (`view_snapshots`):** At 100k creators (45M syncs/mo), naive per-video HTTP serverless jobs explode both worker bills and Postgres WAL/IOPS.
   - *Optimization:* Batch YouTube `videos.list` (`50 IDs/call`), cool down inactive clips >14 days old, write `view_snapshots` **only when metrics change** (or compress daily rollups), and partition `view_snapshots` monthly.
2. **X (Twitter) API Costs (`EXT-007`):** Self-serve X reads bill `$0.005/post` and cap at 3M reads/mo while hiding scale impressions behind `$42k/mo` Enterprise.
   - *Optimization:* Exclude X from launch CPM tracking; support YouTube Shorts, Instagram Reels, and TikTok first (`$0` API cost).
3. **Human Moderation & Fraud Review:** Reviewing 100% of clips manually does not scale past 10k creators.
   - *Optimization:* Shift routine brief validation to Brand Moderation Inboxes (brands review their own campaign clips) and reserve platform Admin Ops strictly for flagged risk anomalies and disputes.
4. **Supabase Auth MAU Overages:** Above `100,000 MAU` on Supabase Pro (`EXT-009`), MAU overages add up—plan connection pooling (`Supavisor`) and read replicas early at Growth stage.

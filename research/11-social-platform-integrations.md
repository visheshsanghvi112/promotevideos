# Social Platform Integrations & View Tracking Architecture

## 1. Promote.fun Observed Behavior vs. Legitimate API Reality
- **Promote.fun Observation (`EV-003`, `EV-022`):** Creators link Instagram, TikTok, YouTube, X, and Facebook by entering `@username` or a profile URL (*"No login or passwords required"*).
- **Critical Gap:** Relying solely on public handles cannot prove ownership cleanly and exposes the tracker to platform anti-scraping defenses or private analytics blind spots (especially on Instagram Stories/insights, TikTok user metrics, and LinkedIn impressions).
- **Our Policy:** Zero unauthorized scraping. Use official OAuth + platform APIs (`EXT-003`–`EXT-007`) and creator-authorized analytics where required.

---

## 2. Platform-by-Platform API Feasibility Matrix (Verified Dec 2026)

| Platform | Official API | Exposed Metrics | Auth & Access Requirements | Quotas & Pricing (`EXT-003`–`EXT-007`) | Reliability & Risks |
|---|---|---|---|---|---|
| **YouTube Shorts** | YouTube Data API v3 + YouTube Analytics API | `viewCount` (start-of-play + TV co-views), `likeCount`, `commentCount`; Analytics `Engaged Views` | API key for public `videos.list`; OAuth (`yt-analytics.readonly`) for `Engaged Views` & ownership | **Free** financially; **10,000 units/day** default (`videos.list` = **1 unit** per up to 50 video IDs! `search.list` = 100 units) | **Highest reliability.** Batching 50 video IDs per `videos.list` call = 500,000 videos/day on default quota. |
| **Instagram Reels** | Meta Instagram Graph API | Unified **`views`** metric (replaced `impressions` & `plays`), `likes`, `comments`, `shares`, `saved`, `reach` | **Business or Creator account required** + Facebook Page link + OAuth + **Meta App Review** | **Free** financially; BUC limit = `4800 * 24h_impressions` per account + `200 calls/user/hour` | **High reliability once approved**, but blocks personal IG accounts and requires formal Meta App Review. |
| **TikTok** | TikTok Display API & Content Posting API | Video `view_count`, `like_count`, `comment_count`, `share_count` (creator's own videos) | Creator OAuth + strict **TikTok App Audit & Review** | **Free**; Display API **600 req/min** sliding window per endpoint; Research API strictly non-commercial | **Moderate/Strict gating.** Display API only reads authenticated creator's own videos—cannot query arbitrary public URLs without creator OAuth. |
| **LinkedIn (B2B)** | Community Management / Member Post Analytics API (`r_member_postAnalytics`) | **`IMPRESSION`** (50% viewable ≥ 300ms), **`MEMBERS_REACHED`**, reactions, comments, reposts, saves, clicks | **OAuth 2.0** + LinkedIn Developer Partner / App Review for `r_member_postAnalytics` | **Free** for approved partners; strict rate limits & data retention policies | **High value, high gating.** Public LinkedIn URLs do NOT show view counts; OAuth `r_member_postAnalytics` is mandatory for automated impression tracking. |
| **X (Twitter)** | X API v2 | Public likes, replies, reposts; **Impressions/views gated to Enterprise** | Pay-per-use Developer Console credits (Enterprise contract for scale impressions) | **$0.005/post read**, **$0.010/user read**; hard cap **3M post reads/mo** self-serve; Enterprise **$42k+/mo** | **Poor unit economics for CPM.** Self-serve API lacks scalable impression tracking; defer X CPM or use OAuth-only/fixed-post models. |

### LinkedIn Special Investigation
Because LinkedIn does not expose post impression counts publicly on profile URLs or unauthenticated pages (`EXT-006`):
1. **Tier 1 (Automated):** Apply for LinkedIn Community Management / Member Post Analytics (`r_member_postAnalytics`) to read `IMPRESSION` and `MEMBERS_REACHED` via creator OAuth.
2. **Tier 2 (Launch Fallback if App Review Pending):** Support **Fixed Fee per Approved Post** and **Verified Click / UTM Conversion** campaigns on LinkedIn from day one, optionally paired with creator-submitted timestamped analytics video/screenshot proof for hybrid impression tiers until OAuth approval lands.

---

## 3. Adaptive Background View-Tracking Architecture

Rather than polling every video at a fixed aggressive interval (which wastes API quota on dead clips and exceeds X/IG limits):

1. **Adaptive Polling Tiers:**
   - **Hot (`0–48h` post-approval or rapid velocity):** Sync every **1–2 hours**.
   - **Warm (`2–14 days`):** Sync every **6–12 hours**.
   - **Cool (`14+ days` / low velocity):** Sync every **24–48 hours**.
   - **Frozen (`Campaign Ended + Hold Settled` or `Cap Reached`):** Stop polling automatically.
2. **Batching & Quota Protection:**
   - Group YouTube `videos.list` calls up to **50 IDs per 1-unit request**.
   - Track per-platform token bucket rate limits in Redis (`Upstash`) before dispatching worker batches.
3. **Resilience & Idempotency:**
   - Job lease locking (`locked_until`) prevents two workers syncing the same clip concurrently.
   - Exponential backoff + jitter on `429`/`5xx`, routing persistent failures (e.g., deleted video `404`, revoked OAuth `401`) to Dead-Letter Queue (`DLQ`) + creator notification (`"Reconnect your TikTok account"`).
   - Every sync writes an immutable `view_snapshots` record (`views, likes, comments, shares, synced_at, raw_status`) so historical growth curves and fraud audits are 100% reproducible.

### Scaling Implications by Volume (Assuming ~5 active submissions per active creator)

| Stage | Creators | Active Submissions | Est. Syncs / Day (Adaptive Avg ~3/day) | Key Bottleneck & Mitigation |
|---|---:|---:|---:|---|
| **Prototype** | 100 | 500 | ~1,500 | Single worker / QStash; well inside free quotas (except X). |
| **Early Launch** | 1,000 | 5,000 | ~15,000 | Apply for YouTube quota increase (>10k if search used, though `videos.list` batched 50 = only 300 units/day!); complete Meta & TikTok App Reviews. |
| **Growth** | 10,000 | 50,000 | ~150,000 | Dedicated BullMQ/Trigger.dev worker pool + Redis rate-limit coordinator + partition `view_snapshots` by month. |
| **Large Scale** | 100,000 | 500,000 | ~1,500,000 | Multi-worker sharded queues by platform, aggressive cooling of stale clips, read-replicas for analytics queries. |

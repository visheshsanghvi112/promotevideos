# Velo Prototype — Free-Tier Setup Guide (Supabase + Razorpay Test Mode)

This prototype runs **100% on free tiers ($0/month)** using Next.js App Router, Supabase Free Tier (PostgreSQL + Auth + RLS + Storage), and Razorpay Test Mode (`rzp_test_...`).

---

## 1. Create a Free Supabase Project ($0/mo)
1. Go to [supabase.com](https://supabase.com) and create a new free-tier project.
2. Open **SQL Editor → New Query** and run the two migration files in order:
   - [`supabase/migrations/001_initial_schema.sql`](./supabase/migrations/001_initial_schema.sql)
   - [`supabase/migrations/002_acid_ledger_functions.sql`](./supabase/migrations/002_acid_ledger_functions.sql)
3. Go to **Project Settings → API** and copy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon / public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` key → `SUPABASE_SERVICE_ROLE_KEY` *(keep secret; used only in server-side Route Handlers)*

*(Optional)* Under **Authentication → Providers**, enable **Email** (and optionally **Google OAuth**).

---

## 2. Configure Razorpay Test Mode ($0)
1. Log in to [dashboard.razorpay.com](https://dashboard.razorpay.com) and switch the top toggle to **Test Mode**.
2. Go to **Account & Settings → API Keys → Generate Test Key**:
   - `Key ID` (`rzp_test_...`) → `NEXT_PUBLIC_RAZORPAY_KEY_ID`
   - `Key Secret` → `RAZORPAY_KEY_SECRET`
3. *(Optional for live webhooks)* Add a test webhook pointing to `https://your-tunnel-or-url/api/webhooks/razorpay` for `payment.captured` and `payment.failed` and set `RAZORPAY_WEBHOOK_SECRET`. Note that the Brand Campaign Checkout also verifies payment signatures synchronously via `POST /api/payments/razorpay/verify`, so local `localhost:3000` testing works immediately without a webhook tunnel.

---

## 3. Configure Local Environment & Run
```bash
cp .env.example .env.local
# Paste your Supabase and Razorpay Test keys into .env.local

npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### How to Test the Full Two-Sided Loop Locally
1. **Sign up** at `/auth` (choose `Creator` or `Brand`, or switch workspaces anytime in the prototype top bar / settings).
2. **As a Brand (`/brand` → `New Campaign`):**
   - Create a campaign (CPM or Fixed reward, min views, per-creator cap, rules, platforms).
   - Click **Fund & Launch with Razorpay Test** → complete payment using Razorpay test card/UPI (`success@razorpay`).
   - Signature verifies server-side and `fund_campaign_escrow()` credits the double-entry escrow ledger atomically.
3. **As a Creator (`/campaigns` → `/campaigns/[slug]` → `/my-campaigns`):**
   - Connect a social account on `/settings/connected-accounts` (YouTube/Instagram/TikTok/LinkedIn with verification code check).
   - Join the campaign (rules & eligibility visible upfront *before* joining!).
   - Submit a video URL.
4. **As Brand / Admin (`/brand/campaigns/[id]` & `/admin`):**
   - Approve the submission in the Brand Moderation Inbox.
   - Trigger **View Sync** (pulls live YouTube Data API v3 stats if `YOUTUBE_API_KEY` is set, or runs a deterministic view-growth snapshot in test mode) → runs `record_view_snapshot_and_accrue()` to credit creator `Pending` balance and deduct `campaign_budgets.remaining_pool_minor`.
   - In `/admin`, release pending hold (`Pending → Available`), approve withdrawal requests (`Available → Clearing → Settled/Failed`), and verify ledger balance (`SUM(debits) == SUM(credits)`).

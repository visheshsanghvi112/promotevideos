-- ==============================================================================
-- Velo Prototype — Initial PostgreSQL Schema & Row-Level Security
-- Designed for Supabase Free Tier ($0/mo)
-- All monetary values stored in integer minor units (paise / cents) as BIGINT.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ------------------------------------------------------------------------------
-- 1. Profiles & Role Management
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT UNIQUE NOT NULL,
    display_name TEXT,
    role TEXT NOT NULL DEFAULT 'creator' CHECK (role IN ('creator', 'brand', 'admin')),
    avatar_url TEXT,
    cover_url TEXT,
    bio TEXT DEFAULT '',
    telegram_handle TEXT,
    upi_id TEXT,
    kyc_status TEXT NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified', 'pending', 'verified')),
    is_private_profile BOOLEAN NOT NULL DEFAULT FALSE,
    notification_mode TEXT NOT NULL DEFAULT 'in_app_and_email' CHECK (notification_mode IN ('in_app_and_email', 'in_app_only', 'email_only')),
    xp_points INTEGER NOT NULL DEFAULT 0,
    reputation_score NUMERIC(5,2) NOT NULL DEFAULT 100.00,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 2. Brand Organizations & Memberships
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    website_url TEXT,
    gstin TEXT,
    billing_address TEXT,
    kyb_status TEXT NOT NULL DEFAULT 'unverified' CHECK (kyb_status IN ('unverified', 'pending', 'verified')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.org_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    member_role TEXT NOT NULL DEFAULT 'owner' CHECK (member_role IN ('owner', 'manager', 'reviewer', 'finance')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (org_id, user_id)
);

-- ------------------------------------------------------------------------------
-- 3. Connected Social Accounts
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.social_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('youtube', 'instagram', 'tiktok', 'linkedin')),
    platform_account_id TEXT NOT NULL,
    handle TEXT NOT NULL,
    profile_url TEXT NOT NULL,
    followers_count BIGINT NOT NULL DEFAULT 0,
    verification_method TEXT NOT NULL DEFAULT 'bio_code' CHECK (verification_method IN ('oauth', 'bio_code')),
    verification_code TEXT,
    status TEXT NOT NULL DEFAULT 'verified' CHECK (status IN ('pending', 'verified', 'reauth_required', 'suspended')),
    videos_posted INTEGER NOT NULL DEFAULT 0,
    total_views BIGINT NOT NULL DEFAULT 0,
    approval_rate NUMERIC(5,2) NOT NULL DEFAULT 100.00,
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (platform, platform_account_id)
);

-- ------------------------------------------------------------------------------
-- 4. Campaigns & Escrowed Budgets
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.campaigns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    slug TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    cover_url TEXT,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_funding', 'pending_approval', 'active', 'paused', 'budget_exhausted', 'ended', 'completed', 'cancelled')),
    visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'invite_only')),
    reward_model TEXT NOT NULL DEFAULT 'cpm' CHECK (reward_model IN ('cpm', 'fixed', 'hybrid')),
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD')),
    cpm_minor BIGINT NOT NULL DEFAULT 0 CHECK (cpm_minor >= 0),
    fixed_reward_minor BIGINT NOT NULL DEFAULT 0 CHECK (fixed_reward_minor >= 0),
    min_views BIGINT NOT NULL DEFAULT 1000 CHECK (min_views >= 0),
    max_per_submission_minor BIGINT NOT NULL DEFAULT 1000000 CHECK (max_per_submission_minor >= 0),
    max_per_creator_minor BIGINT NOT NULL DEFAULT 2500000 CHECK (max_per_creator_minor >= 0),
    min_followers BIGINT NOT NULL DEFAULT 0 CHECK (min_followers >= 0),
    platforms TEXT[] NOT NULL DEFAULT ARRAY['youtube', 'instagram']::TEXT[],
    niches TEXT[] NOT NULL DEFAULT ARRAY['Content']::TEXT[],
    geo_tiers TEXT[] NOT NULL DEFAULT ARRAY['IN', 'Global']::TEXT[],
    languages TEXT[] NOT NULL DEFAULT ARRAY['English', 'Hindi']::TEXT[],
    rules_markdown TEXT NOT NULL DEFAULT '',
    required_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    asset_links JSONB NOT NULL DEFAULT '[]'::JSONB,
    require_draft_approval BOOLEAN NOT NULL DEFAULT FALSE,
    start_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    end_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.campaign_budgets (
    campaign_id UUID PRIMARY KEY REFERENCES public.campaigns(id) ON DELETE CASCADE,
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD')),
    funded_pool_minor BIGINT NOT NULL DEFAULT 0 CHECK (funded_pool_minor >= 0),
    platform_fee_minor BIGINT NOT NULL DEFAULT 0 CHECK (platform_fee_minor >= 0),
    tax_minor BIGINT NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
    accrued_minor BIGINT NOT NULL DEFAULT 0 CHECK (accrued_minor >= 0),
    remaining_pool_minor BIGINT NOT NULL DEFAULT 0 CHECK (remaining_pool_minor >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 5. Campaign Participations, Submissions & View Snapshots
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.campaign_participations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending', 'approved', 'denied')),
    accrued_total_minor BIGINT NOT NULL DEFAULT 0 CHECK (accrued_total_minor >= 0),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (campaign_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.content_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    participation_id UUID NOT NULL REFERENCES public.campaign_participations(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    social_account_id UUID NOT NULL REFERENCES public.social_accounts(id) ON DELETE RESTRICT,
    platform TEXT NOT NULL CHECK (platform IN ('youtube', 'instagram', 'tiktok', 'linkedin')),
    post_url TEXT NOT NULL,
    canonical_post_id TEXT NOT NULL,
    title TEXT,
    caption TEXT,
    disclosure_confirmed BOOLEAN NOT NULL DEFAULT TRUE,
    status TEXT NOT NULL DEFAULT 'pending_review' CHECK (status IN ('draft', 'pending_review', 'approved', 'denied', 'tracking', 'flagged', 'completed', 'clawed_back')),
    rejection_reason TEXT,
    current_views BIGINT NOT NULL DEFAULT 0 CHECK (current_views >= 0),
    eligible_views BIGINT NOT NULL DEFAULT 0 CHECK (eligible_views >= 0),
    likes_count BIGINT NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
    comments_count BIGINT NOT NULL DEFAULT 0 CHECK (comments_count >= 0),
    shares_count BIGINT NOT NULL DEFAULT 0 CHECK (shares_count >= 0),
    accrued_minor BIGINT NOT NULL DEFAULT 0 CHECK (accrued_minor >= 0),
    last_synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (campaign_id, canonical_post_id)
);

CREATE TABLE IF NOT EXISTS public.view_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id UUID NOT NULL REFERENCES public.content_submissions(id) ON DELETE CASCADE,
    idempotency_key TEXT UNIQUE NOT NULL,
    views BIGINT NOT NULL CHECK (views >= 0),
    likes BIGINT NOT NULL DEFAULT 0 CHECK (likes >= 0),
    comments BIGINT NOT NULL DEFAULT 0 CHECK (comments >= 0),
    shares BIGINT NOT NULL DEFAULT 0 CHECK (shares >= 0),
    eligible_views BIGINT NOT NULL CHECK (eligible_views >= 0),
    capped_views BIGINT NOT NULL DEFAULT 0 CHECK (capped_views >= 0),
    delta_accrued_minor BIGINT NOT NULL DEFAULT 0,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------------------------
-- 6. Double-Entry Financial Ledger & Payments
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wallet_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_type TEXT NOT NULL CHECK (owner_type IN ('user', 'organization', 'campaign_escrow', 'platform', 'external')),
    owner_id UUID NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency IN ('INR', 'USD')),
    bucket TEXT NOT NULL CHECK (bucket IN ('pending', 'reserved', 'available', 'withdrawal_clearing', 'escrow', 'revenue', 'clearing')),
    balance_minor BIGINT NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (owner_type, owner_id, currency, bucket)
);

CREATE TABLE IF NOT EXISTS public.ledger_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key TEXT UNIQUE NOT NULL,
    tx_type TEXT NOT NULL CHECK (tx_type IN ('campaign_fund', 'cpm_accrual', 'fixed_accrual', 'hold_release', 'withdrawal_lock', 'payout_settle', 'payout_revert', 'clawback', 'refund')),
    reference_type TEXT NOT NULL,
    reference_id UUID NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tx_id UUID NOT NULL REFERENCES public.ledger_transactions(id) ON DELETE RESTRICT,
    wallet_account_id UUID NOT NULL REFERENCES public.wallet_accounts(id) ON DELETE RESTRICT,
    direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    provider TEXT NOT NULL DEFAULT 'razorpay',
    provider_order_id TEXT UNIQUE NOT NULL,
    provider_payment_id TEXT,
    currency TEXT NOT NULL DEFAULT 'INR',
    pool_minor BIGINT NOT NULL CHECK (pool_minor > 0),
    fee_minor BIGINT NOT NULL DEFAULT 0 CHECK (fee_minor >= 0),
    tax_minor BIGINT NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
    total_minor BIGINT NOT NULL CHECK (total_minor > 0),
    status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed', 'refunded')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.payment_webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL,
    event_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    payload JSONB NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (provider, event_id)
);

CREATE TABLE IF NOT EXISTS public.withdrawal_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    currency TEXT NOT NULL DEFAULT 'INR',
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    fee_minor BIGINT NOT NULL DEFAULT 0 CHECK (fee_minor >= 0),
    net_minor BIGINT NOT NULL CHECK (net_minor > 0),
    rail TEXT NOT NULL CHECK (rail IN ('upi', 'bank_imps', 'usdc_test')),
    destination_masked TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('requested', 'pending_approval', 'processing', 'settled', 'failed', 'rejected')),
    provider_ref TEXT,
    idempotency_key TEXT UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    settled_at TIMESTAMPTZ
);

-- ------------------------------------------------------------------------------
-- 7. Fraud Flags, Audit Logs & Notifications
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fraud_flags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    entity_type TEXT NOT NULL CHECK (entity_type IN ('submission', 'withdrawal', 'user')),
    entity_id UUID NOT NULL,
    risk_score INTEGER NOT NULL DEFAULT 0 CHECK (risk_score BETWEEN 0 AND 100),
    reason_codes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'cleared', 'confirmed_abuse')),
    resolution_notes TEXT,
    resolved_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES public.profiles(id),
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    href TEXT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON public.campaigns(status);
CREATE INDEX IF NOT EXISTS idx_submissions_campaign ON public.content_submissions(campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_submissions_user ON public.content_submissions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_snapshots_sub ON public.view_snapshots(submission_id, captured_at DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_entries_wallet ON public.ledger_entries(wallet_account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read, created_at DESC);

-- ------------------------------------------------------------------------------
-- 8. Signup Bootstrap Trigger (Auto-creates profile + wallet buckets)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    base_username TEXT;
    chosen_role TEXT;
BEGIN
    base_username := LOWER(REGEXP_REPLACE(COALESCE(NEW.raw_user_meta_data->>'username', SPLIT_PART(NEW.email, '@', 1)), '[^a-zA-Z0-9_-]', '', 'g'));
    IF LENGTH(base_username) < 3 THEN
        base_username := 'user_' || SUBSTRING(NEW.id::TEXT, 1, 8);
    END IF;
    -- Ensure uniqueness
    IF EXISTS (SELECT 1 FROM public.profiles WHERE username = base_username) THEN
        base_username := base_username || '_' || SUBSTRING(NEW.id::TEXT, 1, 4);
    END IF;

    chosen_role := COALESCE(NEW.raw_user_meta_data->>'role', 'creator');
    IF chosen_role NOT IN ('creator', 'brand') THEN
        chosen_role := 'creator';
    END IF;

    INSERT INTO public.profiles (id, username, display_name, role)
    VALUES (NEW.id, base_username, COALESCE(NEW.raw_user_meta_data->>'full_name', base_username), chosen_role);

    -- Provision segregated INR wallet buckets
    INSERT INTO public.wallet_accounts (owner_type, owner_id, currency, bucket, balance_minor)
    VALUES
        ('user', NEW.id, 'INR', 'pending', 0),
        ('user', NEW.id, 'INR', 'reserved', 0),
        ('user', NEW.id, 'INR', 'available', 0),
        ('user', NEW.id, 'INR', 'withdrawal_clearing', 0)
    ON CONFLICT DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ------------------------------------------------------------------------------
-- 9. Row-Level Security (RLS)
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_participations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.view_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fraud_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Public read policies (safe non-sensitive marketplace visibility)
CREATE POLICY "Public profiles readable unless private" ON public.profiles
    FOR SELECT USING (is_private_profile = FALSE OR (select auth.uid()) = id);

CREATE POLICY "Public campaigns readable" ON public.campaigns
    FOR SELECT USING (
        (visibility = 'public' AND status IN ('active', 'budget_exhausted', 'ended', 'completed'))
        OR EXISTS (SELECT 1 FROM public.org_members m WHERE m.org_id = campaigns.org_id AND m.user_id = (select auth.uid()))
    );
CREATE POLICY "Public campaign budgets readable" ON public.campaign_budgets
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM public.campaigns c WHERE c.id = campaign_budgets.campaign_id AND (c.visibility = 'public' OR EXISTS (SELECT 1 FROM public.org_members m WHERE m.org_id = c.org_id AND m.user_id = (select auth.uid()))))
    );

CREATE POLICY "Users read own social accounts" ON public.social_accounts
    FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own social accounts" ON public.social_accounts
    FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE POLICY "Users view own participations or org campaigns" ON public.campaign_participations
    FOR SELECT TO authenticated USING (
        (select auth.uid()) = user_id
        OR EXISTS (SELECT 1 FROM public.campaigns c JOIN public.org_members m ON m.org_id = c.org_id WHERE c.id = campaign_participations.campaign_id AND m.user_id = (select auth.uid()))
    );

CREATE POLICY "Submissions readable by owner, org, or approved public feed" ON public.content_submissions
    FOR SELECT USING (
        (select auth.uid()) = user_id
        OR status IN ('approved', 'tracking', 'completed')
        OR EXISTS (SELECT 1 FROM public.campaigns c JOIN public.org_members m ON m.org_id = c.org_id WHERE c.id = content_submissions.campaign_id AND m.user_id = (select auth.uid()))
    );

CREATE POLICY "Users read own wallets" ON public.wallet_accounts
    FOR SELECT TO authenticated USING (owner_type = 'user' AND owner_id = (select auth.uid()));

CREATE POLICY "Users read own withdrawals" ON public.withdrawal_requests
    FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

CREATE POLICY "Users manage own notifications" ON public.notifications
    FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "Org members read own orgs" ON public.organizations
    FOR SELECT TO authenticated USING (
        owner_id = (select auth.uid())
        OR EXISTS (SELECT 1 FROM public.org_members m WHERE m.org_id = organizations.id AND m.user_id = (select auth.uid()))
    );
CREATE POLICY "Users create own orgs" ON public.organizations
    FOR INSERT TO authenticated WITH CHECK (owner_id = (select auth.uid()));
CREATE POLICY "Org members read memberships" ON public.org_members
    FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

-- ==============================================================================
-- Velo Production Upgrade — Invite-Only Campaigns, KYC/KYB Verification Queue,
-- Creator Referrals, Live XP/Reputation Progression, Support Tickets &
-- 7-Day Soft-Deletion Execution
-- ==============================================================================

-- 1. Invite-Only Campaigns & Invitations
ALTER TABLE public.campaigns
    ADD COLUMN IF NOT EXISTS invite_code TEXT UNIQUE;

CREATE TABLE IF NOT EXISTS public.campaign_invitations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    invited_user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    invited_email TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
    created_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_campaign_invitations_campaign ON public.campaign_invitations(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_invitations_user ON public.campaign_invitations(invited_user_id);
CREATE INDEX IF NOT EXISTS idx_campaign_invitations_created_by ON public.campaign_invitations(created_by);

ALTER TABLE public.campaign_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Brand members and invited creators read invitations" ON public.campaign_invitations;
CREATE POLICY "Brand members and invited creators read invitations" ON public.campaign_invitations
    FOR SELECT TO authenticated
    USING (
        (select auth.uid()) = invited_user_id
        OR EXISTS (
            SELECT 1 FROM public.campaigns c
            JOIN public.org_members m ON m.org_id = c.org_id
            WHERE c.id = campaign_invitations.campaign_id AND m.user_id = (select auth.uid())
        )
    );

-- 2. Creator KYC / Brand KYB Verification Requests
CREATE TABLE IF NOT EXISTS public.verification_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_type TEXT NOT NULL CHECK (subject_type IN ('creator_kyc', 'brand_kyb')),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    org_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    legal_name TEXT NOT NULL,
    tax_id_masked TEXT NOT NULL,
    document_url TEXT NOT NULL,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewer_notes TEXT,
    reviewed_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_verification_requests_user ON public.verification_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_org ON public.verification_requests(org_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_reviewed_by ON public.verification_requests(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON public.verification_requests(status, created_at DESC);

ALTER TABLE public.verification_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own verification requests" ON public.verification_requests;
CREATE POLICY "Users read own verification requests" ON public.verification_requests
    FOR SELECT TO authenticated
    USING (
        (select auth.uid()) = user_id
        OR (
            org_id IS NOT NULL AND EXISTS (
                SELECT 1 FROM public.org_members m
                WHERE m.org_id = verification_requests.org_id AND m.user_id = (select auth.uid())
            )
        )
    );

-- 3. Creator Referral Program
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE,
    ADD COLUMN IF NOT EXISTS referred_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_profiles_referred_by ON public.profiles(referred_by_user_id);

UPDATE public.profiles
SET referral_code = 'VELO-' || UPPER(SUBSTRING(REPLACE(id::TEXT, '-', ''), 1, 6))
WHERE referral_code IS NULL;

CREATE TABLE IF NOT EXISTS public.referral_rewards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    referrer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    referred_user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
    submission_id UUID REFERENCES public.content_submissions(id) ON DELETE SET NULL,
    bonus_minor BIGINT NOT NULL DEFAULT 10000 CHECK (bonus_minor > 0), -- ₹100.00 referral bonus
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'credited', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_referral_rewards_referrer ON public.referral_rewards(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referral_rewards_submission ON public.referral_rewards(submission_id);

ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Referrers and referred users read referral rewards" ON public.referral_rewards;
CREATE POLICY "Referrers and referred users read referral rewards" ON public.referral_rewards
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = referrer_id OR (select auth.uid()) = referred_user_id);

-- 4. Support & Dispute Tickets
CREATE TABLE IF NOT EXISTS public.support_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK (category IN ('payout', 'campaign', 'kyc', 'account', 'other')),
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
    admin_response TEXT,
    resolved_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON public.support_tickets(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_resolved_by ON public.support_tickets(resolved_by);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets(status, created_at DESC);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own support tickets" ON public.support_tickets;
CREATE POLICY "Users read own support tickets" ON public.support_tickets
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

-- 5. Track operator who manually settled a withdrawal
ALTER TABLE public.withdrawal_requests
    ADD COLUMN IF NOT EXISTS settled_by UUID REFERENCES public.profiles(id);

CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_settled_by ON public.withdrawal_requests(settled_by);

-- 6. Award XP & Reputation Score Atomically (server service_role only)
CREATE OR REPLACE FUNCTION public.award_creator_xp(
    p_user_id UUID,
    p_xp_delta INT,
    p_reputation_delta NUMERIC DEFAULT 0
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_xp INT;
    v_rep NUMERIC(5,2);
BEGIN
    UPDATE public.profiles
    SET xp_points = GREATEST(0, xp_points + p_xp_delta),
        reputation_score = LEAST(100.00, GREATEST(0.00, reputation_score + p_reputation_delta)),
        updated_at = NOW()
    WHERE id = p_user_id
    RETURNING xp_points, reputation_score INTO v_xp, v_rep;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('status', 'user_not_found');
    END IF;

    RETURN jsonb_build_object('status', 'updated', 'xp_points', v_xp, 'reputation_score', v_rep);
END;
$$;

-- 7. Execute Due Soft-Deletions after Grace Window (Preserves Financial Ledger History)
CREATE OR REPLACE FUNCTION public.execute_due_account_deletions(
    p_grace_days INT DEFAULT 7
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_prof RECORD;
    v_anonymized INT := 0;
BEGIN
    FOR v_prof IN
        SELECT id
        FROM public.profiles
        WHERE deletion_requested_at IS NOT NULL
          AND deleted_at IS NULL
          AND deletion_requested_at <= NOW() - make_interval(days => GREATEST(0, p_grace_days))
        ORDER BY deletion_requested_at ASC
    LOOP
        UPDATE public.profiles
        SET username = 'deleted_' || SUBSTRING(REPLACE(v_prof.id::TEXT, '-', ''), 1, 10),
            display_name = 'Deleted User',
            bio = '',
            avatar_url = NULL,
            cover_url = NULL,
            telegram_handle = NULL,
            upi_id = NULL,
            is_private_profile = TRUE,
            notification_mode = 'in_app_only',
            deleted_at = NOW(),
            deletion_requested_at = NULL,
            updated_at = NOW()
        WHERE id = v_prof.id;

        INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
        VALUES (v_prof.id, 'account.anonymized_after_grace', 'profile', v_prof.id, jsonb_build_object('grace_days', p_grace_days));

        v_anonymized := v_anonymized + 1;
    END LOOP;

    RETURN jsonb_build_object('status', 'completed', 'anonymized_count', v_anonymized);
END;
$$;

-- 8. Update handle_new_user() to generate referral_code & link referred_by_user_id
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    base_username TEXT;
    meta_role TEXT;
    chosen_role TEXT;
    is_onboarded BOOLEAN;
    v_org_id UUID;
    v_ref_code TEXT;
    v_input_ref TEXT;
    v_referrer_id UUID;
BEGIN
    base_username := LOWER(REGEXP_REPLACE(COALESCE(NEW.raw_user_meta_data->>'username', SPLIT_PART(NEW.email, '@', 1)), '[^a-zA-Z0-9_-]', '', 'g'));
    IF LENGTH(base_username) < 3 THEN
        base_username := 'user_' || SUBSTRING(NEW.id::TEXT, 1, 8);
    END IF;
    IF EXISTS (SELECT 1 FROM public.profiles WHERE username = base_username) THEN
        base_username := base_username || '_' || SUBSTRING(NEW.id::TEXT, 1, 4);
    END IF;

    meta_role := NEW.raw_user_meta_data->>'role';
    IF meta_role IN ('creator', 'brand') THEN
        chosen_role := meta_role;
        is_onboarded := TRUE;
    ELSE
        chosen_role := 'creator';
        is_onboarded := FALSE;
    END IF;

    v_ref_code := 'VELO-' || UPPER(SUBSTRING(REPLACE(NEW.id::TEXT, '-', ''), 1, 6));
    v_input_ref := UPPER(NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'referral_code', '')), ''));
    IF v_input_ref IS NOT NULL THEN
        SELECT id INTO v_referrer_id
        FROM public.profiles
        WHERE referral_code = v_input_ref AND id <> NEW.id
        LIMIT 1;
    END IF;

    INSERT INTO public.profiles (id, username, display_name, role, onboarding_completed, referral_code, referred_by_user_id)
    VALUES (NEW.id, base_username, COALESCE(NEW.raw_user_meta_data->>'full_name', base_username), chosen_role, is_onboarded, v_ref_code, v_referrer_id);

    INSERT INTO public.wallet_accounts (owner_type, owner_id, currency, bucket, balance_minor)
    VALUES
        ('user', NEW.id, 'INR', 'pending', 0),
        ('user', NEW.id, 'INR', 'reserved', 0),
        ('user', NEW.id, 'INR', 'available', 0),
        ('user', NEW.id, 'INR', 'withdrawal_clearing', 0)
    ON CONFLICT DO NOTHING;

    IF chosen_role = 'brand' THEN
        INSERT INTO public.organizations (owner_id, name, slug)
        VALUES (
            NEW.id,
            COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'org_name'), ''), INITCAP(base_username) || ' Studio'),
            'brand-' || SUBSTRING(NEW.id::TEXT, 1, 8) || '-' || SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 4)
        )
        RETURNING id INTO v_org_id;

        INSERT INTO public.org_members (org_id, user_id, member_role)
        VALUES (v_org_id, NEW.id, 'owner')
        ON CONFLICT DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.award_creator_xp(UUID, INT, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.award_creator_xp(UUID, INT, NUMERIC) TO service_role;

REVOKE ALL ON FUNCTION public.execute_due_account_deletions(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.execute_due_account_deletions(INT) TO service_role;

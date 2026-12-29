-- ==============================================================================
-- Velo — Fix Fixed/Hybrid Accruals, T+7 Auto Hold Release, Brand Credit Reuse,
--       2-Step Draft Approval Workflow & Brand Signup Org Auto-Provisioning
-- ==============================================================================

-- 1. Draft Approval lifecycle status on content_submissions
ALTER TABLE public.content_submissions
    ADD COLUMN IF NOT EXISTS draft_status TEXT NOT NULL DEFAULT 'not_required'
        CHECK (draft_status IN ('not_required', 'pending_draft', 'draft_approved', 'draft_denied'));

-- 2. Fix record_view_snapshot_and_accrue to compute CPM, FIXED, and HYBRID payouts
CREATE OR REPLACE FUNCTION public.record_view_snapshot_and_accrue(
    p_submission_id UUID,
    p_idempotency_key TEXT,
    p_views BIGINT,
    p_likes BIGINT,
    p_comments BIGINT,
    p_shares BIGINT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_sub public.content_submissions%ROWTYPE;
    v_camp public.campaigns%ROWTYPE;
    v_budget public.campaign_budgets%ROWTYPE;
    v_part public.campaign_participations%ROWTYPE;
    v_escrow_wallet UUID;
    v_pending_wallet UUID;
    v_cpm_portion BIGINT := 0;
    v_fixed_portion BIGINT := 0;
    v_gross_cum_minor BIGINT := 0;
    v_sub_capped_minor BIGINT := 0;
    v_raw_delta_minor BIGINT := 0;
    v_creator_rem_minor BIGINT := 0;
    v_final_delta_minor BIGINT := 0;
    v_capped_views BIGINT := 0;
    v_eligible_views BIGINT := 0;
    v_tx_id UUID;
    v_tx_type TEXT := 'cpm_accrual';
BEGIN
    IF EXISTS (SELECT 1 FROM public.view_snapshots WHERE idempotency_key = p_idempotency_key) THEN
        RETURN jsonb_build_object('status', 'duplicate_snapshot', 'delta_minor', 0);
    END IF;

    SELECT * INTO v_sub FROM public.content_submissions WHERE id = p_submission_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Submission not found';
    END IF;

    -- Deterministic lock order: campaign -> campaign_budget -> participation -> submission -> wallets
    SELECT * INTO v_camp FROM public.campaigns WHERE id = v_sub.campaign_id FOR UPDATE;
    SELECT * INTO v_budget FROM public.campaign_budgets WHERE campaign_id = v_sub.campaign_id FOR UPDATE;
    SELECT * INTO v_part FROM public.campaign_participations WHERE id = v_sub.participation_id FOR UPDATE;
    SELECT * INTO v_sub FROM public.content_submissions WHERE id = p_submission_id FOR UPDATE;

    -- Only approved/tracking submissions on active campaigns accrue rewards
    IF v_sub.status NOT IN ('approved', 'tracking') OR v_camp.status <> 'active' THEN
        INSERT INTO public.view_snapshots (submission_id, idempotency_key, views, likes, comments, shares, eligible_views, capped_views, delta_accrued_minor)
        VALUES (p_submission_id, p_idempotency_key, p_views, p_likes, p_comments, p_shares, 0, p_views, 0);

        UPDATE public.content_submissions
        SET current_views = GREATEST(current_views, p_views),
            likes_count = GREATEST(likes_count, p_likes),
            comments_count = GREATEST(comments_count, p_comments),
            shares_count = GREATEST(shares_count, p_shares),
            last_synced_at = NOW(),
            updated_at = NOW()
        WHERE id = p_submission_id;

        RETURN jsonb_build_object('status', 'synced_no_accrual', 'delta_minor', 0);
    END IF;

    -- Fixed reward component applies immediately on approved/tracking posts for 'fixed' and 'hybrid' models
    IF v_camp.reward_model IN ('fixed', 'hybrid') THEN
        v_fixed_portion := GREATEST(0, COALESCE(v_camp.fixed_reward_minor, 0));
    END IF;

    -- CPM component applies when views meet campaign minimum view floor
    IF v_camp.reward_model IN ('cpm', 'hybrid') AND p_views >= v_camp.min_views THEN
        v_cpm_portion := (p_views * GREATEST(0, COALESCE(v_camp.cpm_minor, 0))) / 1000;
        v_eligible_views := p_views;
    ELSIF v_camp.reward_model = 'fixed' THEN
        v_cpm_portion := 0;
        v_eligible_views := p_views;
    END IF;

    IF v_camp.reward_model = 'fixed' THEN
        v_gross_cum_minor := v_fixed_portion;
        v_tx_type := 'fixed_accrual';
    ELSE
        v_gross_cum_minor := v_fixed_portion + v_cpm_portion;
        v_tx_type := 'cpm_accrual';
    END IF;

    -- Apply per-submission cap, per-creator cap, and remaining escrow pool
    v_sub_capped_minor := LEAST(v_gross_cum_minor, v_camp.max_per_submission_minor);
    v_raw_delta_minor := GREATEST(0, v_sub_capped_minor - v_sub.accrued_minor);

    v_creator_rem_minor := GREATEST(0, v_camp.max_per_creator_minor - v_part.accrued_total_minor);
    v_final_delta_minor := LEAST(v_raw_delta_minor, v_creator_rem_minor, v_budget.remaining_pool_minor);

    IF v_raw_delta_minor > v_final_delta_minor AND v_camp.cpm_minor > 0 THEN
        v_capped_views := ((v_raw_delta_minor - v_final_delta_minor) * 1000) / v_camp.cpm_minor;
    END IF;

    IF v_final_delta_minor > 0 THEN
        v_escrow_wallet := public.ensure_wallet_account('campaign_escrow', v_camp.id, v_camp.currency, 'escrow');
        v_pending_wallet := public.ensure_wallet_account('user', v_sub.user_id, v_camp.currency, 'pending');

        PERFORM 1 FROM public.wallet_accounts WHERE id = v_escrow_wallet FOR UPDATE;
        PERFORM 1 FROM public.wallet_accounts WHERE id = v_pending_wallet FOR UPDATE;

        INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
        VALUES (
            'accrual_' || p_idempotency_key,
            v_tx_type,
            'content_submission',
            v_sub.id,
            CASE
                WHEN v_camp.reward_model = 'fixed' THEN 'Approved post fixed payout for ' || v_camp.title
                WHEN v_camp.reward_model = 'hybrid' THEN 'Hybrid fixed + CPM accrual for ' || v_camp.title
                ELSE 'Cumulative CPM accrual for ' || v_camp.title
            END
        )
        RETURNING id INTO v_tx_id;

        INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
        VALUES
            (v_tx_id, v_escrow_wallet, 'debit', v_final_delta_minor),
            (v_tx_id, v_pending_wallet, 'credit', v_final_delta_minor);

        UPDATE public.wallet_accounts SET balance_minor = balance_minor - v_final_delta_minor, updated_at = NOW() WHERE id = v_escrow_wallet;
        UPDATE public.wallet_accounts SET balance_minor = balance_minor + v_final_delta_minor, updated_at = NOW() WHERE id = v_pending_wallet;

        UPDATE public.campaign_budgets
        SET accrued_minor = accrued_minor + v_final_delta_minor,
            remaining_pool_minor = remaining_pool_minor - v_final_delta_minor,
            updated_at = NOW()
        WHERE campaign_id = v_camp.id;

        UPDATE public.campaign_participations
        SET accrued_total_minor = accrued_total_minor + v_final_delta_minor
        WHERE id = v_part.id;

        IF (v_budget.remaining_pool_minor - v_final_delta_minor) <= 0 THEN
            UPDATE public.campaigns SET status = 'budget_exhausted', updated_at = NOW() WHERE id = v_camp.id;
        END IF;
    END IF;

    INSERT INTO public.view_snapshots (submission_id, idempotency_key, views, likes, comments, shares, eligible_views, capped_views, delta_accrued_minor)
    VALUES (p_submission_id, p_idempotency_key, p_views, p_likes, p_comments, p_shares, v_eligible_views, v_capped_views, v_final_delta_minor);

    UPDATE public.content_submissions
    SET status = 'tracking',
        current_views = GREATEST(current_views, p_views),
        eligible_views = GREATEST(eligible_views, v_eligible_views),
        likes_count = GREATEST(likes_count, p_likes),
        comments_count = GREATEST(comments_count, p_comments),
        shares_count = GREATEST(shares_count, p_shares),
        accrued_minor = accrued_minor + v_final_delta_minor,
        last_synced_at = NOW(),
        updated_at = NOW()
    WHERE id = p_submission_id;

    RETURN jsonb_build_object(
        'status', 'accrued',
        'reward_model', v_camp.reward_model,
        'delta_minor', v_final_delta_minor,
        'total_accrued_minor', v_sub.accrued_minor + v_final_delta_minor
    );
END;
$$;

-- 3. Automatic T+7 Hold Release RPC (Releases matured accruals from pending -> available)
CREATE OR REPLACE FUNCTION public.release_matured_pending_balances(
    p_hold_days INT DEFAULT 7
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_wallet RECORD;
    v_matured_credits BIGINT;
    v_settled_debits BIGINT;
    v_releasable BIGINT;
    v_res JSONB;
    v_users_released INT := 0;
    v_total_released BIGINT := 0;
    v_day_key TEXT := TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD');
BEGIN
    FOR v_wallet IN
        SELECT id, owner_id, currency, balance_minor
        FROM public.wallet_accounts
        WHERE owner_type = 'user' AND bucket = 'pending' AND balance_minor > 0
        ORDER BY owner_id
    LOOP
        SELECT COALESCE(SUM(le.amount_minor), 0) INTO v_matured_credits
        FROM public.ledger_entries le
        JOIN public.ledger_transactions lt ON lt.id = le.tx_id
        WHERE le.wallet_account_id = v_wallet.id
          AND le.direction = 'credit'
          AND lt.tx_type IN ('cpm_accrual', 'fixed_accrual')
          AND le.created_at <= NOW() - make_interval(days => GREATEST(0, p_hold_days));

        SELECT COALESCE(SUM(le.amount_minor), 0) INTO v_settled_debits
        FROM public.ledger_entries le
        WHERE le.wallet_account_id = v_wallet.id
          AND le.direction = 'debit';

        v_releasable := LEAST(v_wallet.balance_minor, GREATEST(0, v_matured_credits - v_settled_debits));

        IF v_releasable > 0 THEN
            v_res := public.release_user_pending_balance(
                v_wallet.owner_id,
                v_wallet.currency,
                v_releasable,
                'auto_t' || p_hold_days || '_' || v_wallet.owner_id || '_' || v_day_key
            );
            IF COALESCE((v_res->>'released_minor')::BIGINT, 0) > 0 THEN
                v_users_released := v_users_released + 1;
                v_total_released := v_total_released + (v_res->>'released_minor')::BIGINT;
            END IF;
        END IF;
    END LOOP;

    RETURN jsonb_build_object(
        'status', 'completed',
        'hold_days', p_hold_days,
        'users_released', v_users_released,
        'total_released_minor', v_total_released
    );
END;
$$;

-- 4. Fund Campaign Directly From Refunded Brand Organization Credit (0% extra fee)
CREATE OR REPLACE FUNCTION public.fund_campaign_from_org_credit(
    p_campaign_id UUID,
    p_org_id UUID,
    p_amount_minor BIGINT,
    p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_camp public.campaigns%ROWTYPE;
    v_org_wallet UUID;
    v_escrow_wallet UUID;
    v_org_bal BIGINT;
    v_tx_id UUID;
BEGIN
    IF p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Amount must be positive';
    END IF;

    IF EXISTS (SELECT 1 FROM public.ledger_transactions WHERE idempotency_key = p_idempotency_key) THEN
        RETURN jsonb_build_object('status', 'already_processed');
    END IF;

    SELECT * INTO v_camp FROM public.campaigns WHERE id = p_campaign_id FOR UPDATE;
    IF NOT FOUND OR v_camp.org_id <> p_org_id THEN
        RAISE EXCEPTION 'Campaign not found in brand workspace';
    END IF;

    IF v_camp.status IN ('ended', 'completed', 'cancelled') THEN
        RAISE EXCEPTION 'Cannot fund an ended or cancelled campaign';
    END IF;

    v_org_wallet := public.ensure_wallet_account('organization', p_org_id, v_camp.currency, 'available');
    v_escrow_wallet := public.ensure_wallet_account('campaign_escrow', v_camp.id, v_camp.currency, 'escrow');

    SELECT balance_minor INTO v_org_bal FROM public.wallet_accounts WHERE id = v_org_wallet FOR UPDATE;
    PERFORM 1 FROM public.wallet_accounts WHERE id = v_escrow_wallet FOR UPDATE;

    IF v_org_bal < p_amount_minor THEN
        RAISE EXCEPTION 'Insufficient brand refund credit balance';
    END IF;

    INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
    VALUES (p_idempotency_key, 'campaign_fund', 'campaign', v_camp.id, 'Campaign funded from Brand Org refund credit')
    RETURNING id INTO v_tx_id;

    INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
    VALUES
        (v_tx_id, v_org_wallet, 'debit', p_amount_minor),
        (v_tx_id, v_escrow_wallet, 'credit', p_amount_minor);

    UPDATE public.wallet_accounts SET balance_minor = balance_minor - p_amount_minor, updated_at = NOW() WHERE id = v_org_wallet;
    UPDATE public.wallet_accounts SET balance_minor = balance_minor + p_amount_minor, updated_at = NOW() WHERE id = v_escrow_wallet;

    UPDATE public.campaign_budgets
    SET funded_pool_minor = funded_pool_minor + p_amount_minor,
        remaining_pool_minor = remaining_pool_minor + p_amount_minor,
        updated_at = NOW()
    WHERE campaign_id = v_camp.id;

    UPDATE public.campaigns
    SET status = 'active', updated_at = NOW()
    WHERE id = v_camp.id AND status IN ('draft', 'pending_funding', 'pending_approval', 'budget_exhausted');

    RETURN jsonb_build_object(
        'status', 'funded_from_org_credit',
        'tx_id', v_tx_id,
        'amount_minor', p_amount_minor
    );
END;
$$;

-- 5. Update handle_new_user() to also provision Brand organization + owner membership immediately on signup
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

    INSERT INTO public.profiles (id, username, display_name, role, onboarding_completed)
    VALUES (NEW.id, base_username, COALESCE(NEW.raw_user_meta_data->>'full_name', base_username), chosen_role, is_onboarded);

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

-- Backfill any existing Brand profiles lacking an organization membership
DO $$
DECLARE
    v_prof RECORD;
    v_new_org UUID;
BEGIN
    FOR v_prof IN
        SELECT p.id, p.username, p.display_name
        FROM public.profiles p
        WHERE p.role = 'brand'
          AND NOT EXISTS (SELECT 1 FROM public.org_members om WHERE om.user_id = p.id)
    LOOP
        INSERT INTO public.organizations (owner_id, name, slug)
        VALUES (
            v_prof.id,
            COALESCE(NULLIF(TRIM(v_prof.display_name), ''), v_prof.username) || ' Studio',
            'brand-' || SUBSTRING(v_prof.id::TEXT, 1, 8) || '-' || SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 4)
        )
        RETURNING id INTO v_new_org;

        INSERT INTO public.org_members (org_id, user_id, member_role)
        VALUES (v_new_org, v_prof.id, 'owner')
        ON CONFLICT DO NOTHING;
    END LOOP;
END $$;

-- Lock down new financial RPCs to service_role only
REVOKE ALL ON FUNCTION public.release_matured_pending_balances(INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_matured_pending_balances(INT) TO service_role;

REVOKE ALL ON FUNCTION public.fund_campaign_from_org_credit(UUID, UUID, BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fund_campaign_from_org_credit(UUID, UUID, BIGINT, TEXT) TO service_role;

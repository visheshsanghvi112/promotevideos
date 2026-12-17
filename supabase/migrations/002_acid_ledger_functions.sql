-- ==============================================================================
-- Velo Prototype — Server-Authoritative ACID Financial Ledger RPC Functions
-- Executed via Supabase service_role inside Next.js Route Handlers only.
-- Guarantees:
--   1. Deterministic row locking (campaigns -> budgets -> participations -> submissions -> wallets)
--   2. Double-entry balanced journal (SUM(debit) == SUM(credit))
--   3. Idempotent operations (replay-safe)
--   4. Cumulative CPM accrual without floating-point drift
-- ==============================================================================

-- Helper: Ensure system/escrow wallet account exists
CREATE OR REPLACE FUNCTION public.ensure_wallet_account(
    p_owner_type TEXT,
    p_owner_id UUID,
    p_currency TEXT,
    p_bucket TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_id UUID;
BEGIN
    INSERT INTO public.wallet_accounts (owner_type, owner_id, currency, bucket, balance_minor)
    VALUES (p_owner_type, p_owner_id, p_currency, p_bucket, 0)
    ON CONFLICT (owner_type, owner_id, currency, bucket) DO NOTHING;

    SELECT id INTO v_id
    FROM public.wallet_accounts
    WHERE owner_type = p_owner_type AND owner_id = p_owner_id AND currency = p_currency AND bucket = p_bucket;

    RETURN v_id;
END;
$$;

-- ------------------------------------------------------------------------------
-- 1. Fund Campaign Escrow (Idempotent Razorpay Payment Capture)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fund_campaign_escrow(
    p_payment_order_id UUID,
    p_provider_payment_id TEXT,
    p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_order public.payment_orders%ROWTYPE;
    v_tx_id UUID;
    v_ext_wallet UUID;
    v_escrow_wallet UUID;
    v_rev_wallet UUID;
    v_platform_id CONSTANT UUID := '00000000-0000-0000-0000-000000000001'::UUID;
BEGIN
    -- Idempotency check
    IF EXISTS (SELECT 1 FROM public.ledger_transactions WHERE idempotency_key = p_idempotency_key) THEN
        RETURN jsonb_build_object('status', 'already_processed');
    END IF;

    SELECT * INTO v_order FROM public.payment_orders WHERE id = p_payment_order_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment order not found';
    END IF;

    IF v_order.status = 'paid' THEN
        RETURN jsonb_build_object('status', 'already_paid');
    END IF;

    v_ext_wallet := public.ensure_wallet_account('external', v_order.org_id, v_order.currency, 'clearing');
    v_escrow_wallet := public.ensure_wallet_account('campaign_escrow', v_order.campaign_id, v_order.currency, 'escrow');
    v_rev_wallet := public.ensure_wallet_account('platform', v_platform_id, v_order.currency, 'revenue');

    INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
    VALUES (p_idempotency_key, 'campaign_fund', 'payment_order', v_order.id, 'Campaign escrow funding via Razorpay')
    RETURNING id INTO v_tx_id;

    -- Balanced double-entry: Debit external clearing, Credit escrow + platform revenue/tax
    INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
    VALUES
        (v_tx_id, v_ext_wallet, 'debit', v_order.total_minor),
        (v_tx_id, v_escrow_wallet, 'credit', v_order.pool_minor);

    IF (v_order.fee_minor + v_order.tax_minor) > 0 THEN
        INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
        VALUES (v_tx_id, v_rev_wallet, 'credit', v_order.fee_minor + v_order.tax_minor);
        UPDATE public.wallet_accounts SET balance_minor = balance_minor + v_order.fee_minor + v_order.tax_minor, updated_at = NOW() WHERE id = v_rev_wallet;
    END IF;

    UPDATE public.wallet_accounts SET balance_minor = balance_minor + v_order.pool_minor, updated_at = NOW() WHERE id = v_escrow_wallet;

    UPDATE public.campaign_budgets
    SET funded_pool_minor = funded_pool_minor + v_order.pool_minor,
        platform_fee_minor = platform_fee_minor + v_order.fee_minor,
        tax_minor = tax_minor + v_order.tax_minor,
        remaining_pool_minor = remaining_pool_minor + v_order.pool_minor,
        updated_at = NOW()
    WHERE campaign_id = v_order.campaign_id;

    UPDATE public.campaigns
    SET status = 'active', updated_at = NOW()
    WHERE id = v_order.campaign_id AND status IN ('draft', 'pending_funding', 'pending_approval');

    UPDATE public.payment_orders
    SET status = 'paid', provider_payment_id = p_provider_payment_id, updated_at = NOW()
    WHERE id = v_order.id;

    RETURN jsonb_build_object('status', 'funded', 'tx_id', v_tx_id, 'pool_minor', v_order.pool_minor);
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. Cumulative CPM View Accrual (Atomic Row-Locked)
-- ------------------------------------------------------------------------------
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
    v_gross_cum_minor BIGINT;
    v_sub_capped_minor BIGINT;
    v_raw_delta_minor BIGINT;
    v_creator_rem_minor BIGINT;
    v_final_delta_minor BIGINT;
    v_capped_views BIGINT := 0;
    v_tx_id UUID;
BEGIN
    -- Idempotent snapshot check
    IF EXISTS (SELECT 1 FROM public.view_snapshots WHERE idempotency_key = p_idempotency_key) THEN
        RETURN jsonb_build_object('status', 'duplicate_snapshot', 'delta_minor', 0);
    END IF;

    -- Fetch submission IDs first to determine lock targets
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
        SET current_views = p_views, likes_count = p_likes, comments_count = p_comments, shares_count = p_shares, last_synced_at = NOW(), updated_at = NOW()
        WHERE id = p_submission_id;

        RETURN jsonb_build_object('status', 'synced_no_accrual', 'delta_minor', 0);
    END IF;

    -- Cumulative CPM calculation using integer floor
    IF p_views < v_camp.min_views THEN
        v_gross_cum_minor := 0;
    ELSE
        v_gross_cum_minor := (p_views * v_camp.cpm_minor) / 1000;
    END IF;

    -- Apply per-submission cap
    v_sub_capped_minor := LEAST(v_gross_cum_minor, v_camp.max_per_submission_minor);
    v_raw_delta_minor := GREATEST(0, v_sub_capped_minor - v_sub.accrued_minor);

    -- Apply per-creator cap & remaining campaign pool
    v_creator_rem_minor := GREATEST(0, v_camp.max_per_creator_minor - v_part.accrued_total_minor);
    v_final_delta_minor := LEAST(v_raw_delta_minor, v_creator_rem_minor, v_budget.remaining_pool_minor);

    IF v_raw_delta_minor > v_final_delta_minor AND v_camp.cpm_minor > 0 THEN
        v_capped_views := ((v_raw_delta_minor - v_final_delta_minor) * 1000) / v_camp.cpm_minor;
    END IF;

    IF v_final_delta_minor > 0 THEN
        v_escrow_wallet := public.ensure_wallet_account('campaign_escrow', v_camp.id, v_camp.currency, 'escrow');
        v_pending_wallet := public.ensure_wallet_account('user', v_sub.user_id, v_camp.currency, 'pending');

        INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
        VALUES ('accrual_' || p_idempotency_key, 'cpm_accrual', 'content_submission', v_sub.id, 'Cumulative CPM accrual for ' || v_camp.title)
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

        -- Auto-transition if campaign budget reached 0
        IF (v_budget.remaining_pool_minor - v_final_delta_minor) <= 0 THEN
            UPDATE public.campaigns SET status = 'budget_exhausted', updated_at = NOW() WHERE id = v_camp.id;
        END IF;
    END IF;

    INSERT INTO public.view_snapshots (submission_id, idempotency_key, views, likes, comments, shares, eligible_views, capped_views, delta_accrued_minor)
    VALUES (p_submission_id, p_idempotency_key, p_views, p_likes, p_comments, p_shares, p_views, v_capped_views, v_final_delta_minor);

    UPDATE public.content_submissions
    SET status = 'tracking',
        current_views = p_views,
        eligible_views = p_views,
        likes_count = p_likes,
        comments_count = p_comments,
        shares_count = p_shares,
        accrued_minor = accrued_minor + v_final_delta_minor,
        last_synced_at = NOW(),
        updated_at = NOW()
    WHERE id = p_submission_id;

    RETURN jsonb_build_object('status', 'accrued', 'delta_minor', v_final_delta_minor, 'total_accrued_minor', v_sub.accrued_minor + v_final_delta_minor);
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. Release Pending Balance to Available (Hold Expiry / Admin Trigger)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.release_user_pending_balance(
    p_user_id UUID,
    p_currency TEXT,
    p_amount_minor BIGINT,
    p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_pending_wallet UUID;
    v_avail_wallet UUID;
    v_pending_bal BIGINT;
    v_release_amt BIGINT;
    v_tx_id UUID;
BEGIN
    IF EXISTS (SELECT 1 FROM public.ledger_transactions WHERE idempotency_key = p_idempotency_key) THEN
        RETURN jsonb_build_object('status', 'already_released');
    END IF;

    v_pending_wallet := public.ensure_wallet_account('user', p_user_id, p_currency, 'pending');
    v_avail_wallet := public.ensure_wallet_account('user', p_user_id, p_currency, 'available');

    SELECT balance_minor INTO v_pending_bal FROM public.wallet_accounts WHERE id = v_pending_wallet FOR UPDATE;
    PERFORM 1 FROM public.wallet_accounts WHERE id = v_avail_wallet FOR UPDATE;

    v_release_amt := LEAST(v_pending_bal, p_amount_minor);
    IF v_release_amt <= 0 THEN
        RETURN jsonb_build_object('status', 'nothing_to_release', 'released_minor', 0);
    END IF;

    INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
    VALUES (p_idempotency_key, 'hold_release', 'user', p_user_id, 'Holding period cleared -> available for withdrawal')
    RETURNING id INTO v_tx_id;

    INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
    VALUES
        (v_tx_id, v_pending_wallet, 'debit', v_release_amt),
        (v_tx_id, v_avail_wallet, 'credit', v_release_amt);

    UPDATE public.wallet_accounts SET balance_minor = balance_minor - v_release_amt, updated_at = NOW() WHERE id = v_pending_wallet;
    UPDATE public.wallet_accounts SET balance_minor = balance_minor + v_release_amt, updated_at = NOW() WHERE id = v_avail_wallet;

    RETURN jsonb_build_object('status', 'released', 'released_minor', v_release_amt);
END;
$$;

-- ------------------------------------------------------------------------------
-- 4. Request Atomic Withdrawal Lock (Available -> Withdrawal Clearing)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_withdrawal_lock(
    p_user_id UUID,
    p_currency TEXT,
    p_amount_minor BIGINT,
    p_rail TEXT,
    p_destination_masked TEXT,
    p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_avail_wallet UUID;
    v_clear_wallet UUID;
    v_avail_bal BIGINT;
    v_req_id UUID;
    v_tx_id UUID;
BEGIN
    IF EXISTS (SELECT 1 FROM public.withdrawal_requests WHERE idempotency_key = p_idempotency_key) THEN
        RETURN jsonb_build_object('status', 'duplicate_request');
    END IF;

    v_avail_wallet := public.ensure_wallet_account('user', p_user_id, p_currency, 'available');
    v_clear_wallet := public.ensure_wallet_account('user', p_user_id, p_currency, 'withdrawal_clearing');

    SELECT balance_minor INTO v_avail_bal FROM public.wallet_accounts WHERE id = v_avail_wallet FOR UPDATE;
    PERFORM 1 FROM public.wallet_accounts WHERE id = v_clear_wallet FOR UPDATE;

    IF v_avail_bal < p_amount_minor OR p_amount_minor <= 0 THEN
        RAISE EXCEPTION 'Insufficient available balance';
    END IF;

    INSERT INTO public.withdrawal_requests (user_id, currency, amount_minor, fee_minor, net_minor, rail, destination_masked, status, idempotency_key)
    VALUES (p_user_id, p_currency, p_amount_minor, 0, p_amount_minor, p_rail, p_destination_masked, 'pending_approval', p_idempotency_key)
    RETURNING id INTO v_req_id;

    INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
    VALUES ('wd_lock_' || p_idempotency_key, 'withdrawal_lock', 'withdrawal_request', v_req_id, 'Locked funds for ' || p_rail || ' withdrawal')
    RETURNING id INTO v_tx_id;

    INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
    VALUES
        (v_tx_id, v_avail_wallet, 'debit', p_amount_minor),
        (v_tx_id, v_clear_wallet, 'credit', p_amount_minor);

    UPDATE public.wallet_accounts SET balance_minor = balance_minor - p_amount_minor, updated_at = NOW() WHERE id = v_avail_wallet;
    UPDATE public.wallet_accounts SET balance_minor = balance_minor + p_amount_minor, updated_at = NOW() WHERE id = v_clear_wallet;

    RETURN jsonb_build_object('status', 'locked', 'withdrawal_id', v_req_id);
END;
$$;

-- ------------------------------------------------------------------------------
-- 5. Settle or Revert Withdrawal (Admin / Payout Webhook)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.finalize_withdrawal(
    p_withdrawal_id UUID,
    p_outcome TEXT, -- 'settled' or 'failed'
    p_provider_ref TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_wd public.withdrawal_requests%ROWTYPE;
    v_clear_wallet UUID;
    v_avail_wallet UUID;
    v_ext_wallet UUID;
    v_tx_id UUID;
BEGIN
    SELECT * INTO v_wd FROM public.withdrawal_requests WHERE id = p_withdrawal_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Withdrawal request not found';
    END IF;

    IF v_wd.status IN ('settled', 'failed', 'rejected') THEN
        RETURN jsonb_build_object('status', 'already_finalized', 'current_status', v_wd.status);
    END IF;

    v_clear_wallet := public.ensure_wallet_account('user', v_wd.user_id, v_wd.currency, 'withdrawal_clearing');
    v_avail_wallet := public.ensure_wallet_account('user', v_wd.user_id, v_wd.currency, 'available');
    v_ext_wallet := public.ensure_wallet_account('external', v_wd.user_id, v_wd.currency, 'clearing');

    PERFORM 1 FROM public.wallet_accounts WHERE id = v_clear_wallet FOR UPDATE;

    IF p_outcome = 'settled' THEN
        INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
        VALUES ('wd_settle_' || v_wd.id, 'payout_settle', 'withdrawal_request', v_wd.id, 'Payout settled (' || COALESCE(p_provider_ref, 'test') || ')')
        RETURNING id INTO v_tx_id;

        INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
        VALUES
            (v_tx_id, v_clear_wallet, 'debit', v_wd.amount_minor),
            (v_tx_id, v_ext_wallet, 'credit', v_wd.amount_minor);

        UPDATE public.wallet_accounts SET balance_minor = balance_minor - v_wd.amount_minor, updated_at = NOW() WHERE id = v_clear_wallet;
        UPDATE public.withdrawal_requests SET status = 'settled', provider_ref = p_provider_ref, settled_at = NOW() WHERE id = v_wd.id;
    ELSE
        PERFORM 1 FROM public.wallet_accounts WHERE id = v_avail_wallet FOR UPDATE;

        INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
        VALUES ('wd_revert_' || v_wd.id, 'payout_revert', 'withdrawal_request', v_wd.id, 'Payout failed/rejected -> reverted to available')
        RETURNING id INTO v_tx_id;

        INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
        VALUES
            (v_tx_id, v_clear_wallet, 'debit', v_wd.amount_minor),
            (v_tx_id, v_avail_wallet, 'credit', v_wd.amount_minor);

        UPDATE public.wallet_accounts SET balance_minor = balance_minor - v_wd.amount_minor, updated_at = NOW() WHERE id = v_clear_wallet;
        UPDATE public.wallet_accounts SET balance_minor = balance_minor + v_wd.amount_minor, updated_at = NOW() WHERE id = v_avail_wallet;
        UPDATE public.withdrawal_requests SET status = 'failed', provider_ref = p_provider_ref WHERE id = v_wd.id;
    END IF;

    RETURN jsonb_build_object('status', p_outcome, 'tx_id', v_tx_id);
END;
$$;

-- Restrict all SECURITY DEFINER financial RPCs to server-side service_role only
REVOKE ALL ON FUNCTION public.ensure_wallet_account(TEXT, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_wallet_account(TEXT, UUID, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.fund_campaign_escrow(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fund_campaign_escrow(UUID, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.record_view_snapshot_and_accrue(UUID, TEXT, BIGINT, BIGINT, BIGINT, BIGINT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_view_snapshot_and_accrue(UUID, TEXT, BIGINT, BIGINT, BIGINT, BIGINT) TO service_role;

REVOKE ALL ON FUNCTION public.release_user_pending_balance(UUID, TEXT, BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_user_pending_balance(UUID, TEXT, BIGINT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.request_withdrawal_lock(UUID, TEXT, BIGINT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_withdrawal_lock(UUID, TEXT, BIGINT, TEXT, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.finalize_withdrawal(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_withdrawal(UUID, TEXT, TEXT) TO service_role;

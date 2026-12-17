-- ==============================================================================
-- Velo Prototype — Storage Bucket, Submission Appeals & Refund/Clawback RPCs
-- ==============================================================================

-- 1. Supabase Storage Bucket (Free Tier 1 GB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'velo-media',
    'velo-media',
    TRUE,
    10485760, -- 10 MB per file
    ARRAY['image/png', 'image/jpeg', 'image/webp', 'application/pdf', 'application/zip', 'application/x-zip-compressed']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies (Folder prefix = user UUID; upsert requires SELECT + INSERT + UPDATE)
DROP POLICY IF EXISTS "Public read velo-media" ON storage.objects;
CREATE POLICY "Public read velo-media" ON storage.objects
    FOR SELECT USING (bucket_id = 'velo-media');

DROP POLICY IF EXISTS "Users upload own velo-media" ON storage.objects;
CREATE POLICY "Users upload own velo-media" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'velo-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);

DROP POLICY IF EXISTS "Users update own velo-media" ON storage.objects;
CREATE POLICY "Users update own velo-media" ON storage.objects
    FOR UPDATE TO authenticated
    USING (bucket_id = 'velo-media' AND (storage.foldername(name))[1] = (select auth.uid())::text)
    WITH CHECK (bucket_id = 'velo-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);

DROP POLICY IF EXISTS "Users delete own velo-media" ON storage.objects;
CREATE POLICY "Users delete own velo-media" ON storage.objects
    FOR DELETE TO authenticated
    USING (bucket_id = 'velo-media' AND (storage.foldername(name))[1] = (select auth.uid())::text);

-- 2. Submission Appeals Table
CREATE TABLE IF NOT EXISTS public.submission_appeals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    submission_id UUID NOT NULL REFERENCES public.content_submissions(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved_overturned', 'upheld')),
    reviewer_notes TEXT,
    reviewed_by UUID REFERENCES public.profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_appeals_submission ON public.submission_appeals(submission_id);
CREATE INDEX IF NOT EXISTS idx_appeals_user ON public.submission_appeals(user_id);
CREATE INDEX IF NOT EXISTS idx_appeals_reviewed_by ON public.submission_appeals(reviewed_by);

ALTER TABLE public.submission_appeals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users and org reviewers read appeals" ON public.submission_appeals
    FOR SELECT TO authenticated
    USING (
        (select auth.uid()) = user_id
        OR EXISTS (
            SELECT 1
            FROM public.content_submissions s
            JOIN public.campaigns c ON c.id = s.campaign_id
            JOIN public.org_members m ON m.org_id = c.org_id
            WHERE s.id = submission_appeals.submission_id AND m.user_id = (select auth.uid())
        )
    );

-- 3. Refund Unspent Campaign Escrow to Brand Org Available Balance
CREATE OR REPLACE FUNCTION public.refund_unspent_campaign_pool(
    p_campaign_id UUID,
    p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_camp public.campaigns%ROWTYPE;
    v_budget public.campaign_budgets%ROWTYPE;
    v_escrow_wallet UUID;
    v_org_wallet UUID;
    v_tx_id UUID;
    v_refund_amt BIGINT;
BEGIN
    IF EXISTS (SELECT 1 FROM public.ledger_transactions WHERE idempotency_key = p_idempotency_key) THEN
        RETURN jsonb_build_object('status', 'already_refunded');
    END IF;

    SELECT * INTO v_camp FROM public.campaigns WHERE id = p_campaign_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Campaign not found';
    END IF;

    SELECT * INTO v_budget FROM public.campaign_budgets WHERE campaign_id = p_campaign_id FOR UPDATE;
    v_refund_amt := COALESCE(v_budget.remaining_pool_minor, 0);

    IF v_refund_amt > 0 THEN
        v_escrow_wallet := public.ensure_wallet_account('campaign_escrow', v_camp.id, v_camp.currency, 'escrow');
        v_org_wallet := public.ensure_wallet_account('organization', v_camp.org_id, v_camp.currency, 'available');

        PERFORM 1 FROM public.wallet_accounts WHERE id = v_escrow_wallet FOR UPDATE;
        PERFORM 1 FROM public.wallet_accounts WHERE id = v_org_wallet FOR UPDATE;

        INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
        VALUES (p_idempotency_key, 'refund', 'campaign', v_camp.id, 'Unspent pool refunded to brand org credit')
        RETURNING id INTO v_tx_id;

        INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
        VALUES
            (v_tx_id, v_escrow_wallet, 'debit', v_refund_amt),
            (v_tx_id, v_org_wallet, 'credit', v_refund_amt);

        UPDATE public.wallet_accounts SET balance_minor = balance_minor - v_refund_amt, updated_at = NOW() WHERE id = v_escrow_wallet;
        UPDATE public.wallet_accounts SET balance_minor = balance_minor + v_refund_amt, updated_at = NOW() WHERE id = v_org_wallet;

        UPDATE public.campaign_budgets
        SET remaining_pool_minor = 0, updated_at = NOW()
        WHERE campaign_id = v_camp.id;
    END IF;

    UPDATE public.campaigns SET status = 'completed', updated_at = NOW() WHERE id = v_camp.id;

    RETURN jsonb_build_object('status', 'completed_and_refunded', 'refunded_minor', v_refund_amt, 'tx_id', v_tx_id);
END;
$$;

-- 4. Fraud Clawback RPC (Reverts Pending Accrued Earnings back to Campaign Escrow)
CREATE OR REPLACE FUNCTION public.clawback_submission_earnings(
    p_submission_id UUID,
    p_reason TEXT,
    p_idempotency_key TEXT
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
    v_pending_wallet UUID;
    v_escrow_wallet UUID;
    v_pending_bal BIGINT;
    v_claw_amt BIGINT;
    v_tx_id UUID;
BEGIN
    IF EXISTS (SELECT 1 FROM public.ledger_transactions WHERE idempotency_key = p_idempotency_key) THEN
        RETURN jsonb_build_object('status', 'already_clawed_back');
    END IF;

    SELECT * INTO v_sub FROM public.content_submissions WHERE id = p_submission_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Submission not found';
    END IF;

    SELECT * INTO v_camp FROM public.campaigns WHERE id = v_sub.campaign_id FOR UPDATE;
    SELECT * INTO v_budget FROM public.campaign_budgets WHERE campaign_id = v_sub.campaign_id FOR UPDATE;
    SELECT * INTO v_part FROM public.campaign_participations WHERE id = v_sub.participation_id FOR UPDATE;
    SELECT * INTO v_sub FROM public.content_submissions WHERE id = p_submission_id FOR UPDATE;

    v_pending_wallet := public.ensure_wallet_account('user', v_sub.user_id, v_camp.currency, 'pending');
    v_escrow_wallet := public.ensure_wallet_account('campaign_escrow', v_camp.id, v_camp.currency, 'escrow');

    SELECT balance_minor INTO v_pending_bal FROM public.wallet_accounts WHERE id = v_pending_wallet FOR UPDATE;
    PERFORM 1 FROM public.wallet_accounts WHERE id = v_escrow_wallet FOR UPDATE;

    v_claw_amt := LEAST(v_sub.accrued_minor, v_pending_bal);

    IF v_claw_amt > 0 THEN
        INSERT INTO public.ledger_transactions (idempotency_key, tx_type, reference_type, reference_id, description)
        VALUES (p_idempotency_key, 'clawback', 'content_submission', v_sub.id, 'Fraud clawback: ' || COALESCE(p_reason, 'Policy violation'))
        RETURNING id INTO v_tx_id;

        INSERT INTO public.ledger_entries (tx_id, wallet_account_id, direction, amount_minor)
        VALUES
            (v_tx_id, v_pending_wallet, 'debit', v_claw_amt),
            (v_tx_id, v_escrow_wallet, 'credit', v_claw_amt);

        UPDATE public.wallet_accounts SET balance_minor = balance_minor - v_claw_amt, updated_at = NOW() WHERE id = v_pending_wallet;
        UPDATE public.wallet_accounts SET balance_minor = balance_minor + v_claw_amt, updated_at = NOW() WHERE id = v_escrow_wallet;

        UPDATE public.campaign_budgets
        SET accrued_minor = GREATEST(0, accrued_minor - v_claw_amt),
            remaining_pool_minor = remaining_pool_minor + v_claw_amt,
            updated_at = NOW()
        WHERE campaign_id = v_camp.id;

        UPDATE public.campaign_participations
        SET accrued_total_minor = GREATEST(0, accrued_total_minor - v_claw_amt)
        WHERE id = v_part.id;
    END IF;

    UPDATE public.content_submissions
    SET status = 'clawed_back',
        rejection_reason = COALESCE(p_reason, 'Confirmed fraud / invalid traffic'),
        accrued_minor = GREATEST(0, accrued_minor - v_claw_amt),
        updated_at = NOW()
    WHERE id = v_sub.id;

    RETURN jsonb_build_object('status', 'clawed_back', 'clawed_minor', v_claw_amt, 'tx_id', v_tx_id);
END;
$$;

REVOKE ALL ON FUNCTION public.refund_unspent_campaign_pool(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_unspent_campaign_pool(UUID, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.clawback_submission_earnings(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clawback_submission_earnings(UUID, TEXT, TEXT) TO service_role;

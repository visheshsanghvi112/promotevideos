-- ==============================================================================
-- Velo — Strict Role Onboarding & Direct Razorpay Payout Tracking
-- ==============================================================================

-- 1. Track one-time onboarding role lock on profiles (for OAuth first-login choice)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN NOT NULL DEFAULT TRUE;

-- Update handle_new_user() so email/explicit signups mark onboarding_completed = TRUE,
-- whereas OAuth signups without explicit role prompt once at /onboarding.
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

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- 2. Direct Razorpay Payouts columns & rail constraints on withdrawal_requests
DO $$
DECLARE
    c_name TEXT;
BEGIN
    SELECT con.conname INTO c_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'withdrawal_requests'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) LIKE '%rail%';
    IF c_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.withdrawal_requests DROP CONSTRAINT %I', c_name);
    END IF;
END $$;

ALTER TABLE public.withdrawal_requests
    ADD CONSTRAINT withdrawal_requests_rail_check
        CHECK (rail IN ('razorpay_upi', 'razorpay_imps', 'upi', 'bank_imps', 'usdc_test')),
    ADD COLUMN IF NOT EXISTS provider_contact_id TEXT,
    ADD COLUMN IF NOT EXISTS provider_fund_account_id TEXT,
    ADD COLUMN IF NOT EXISTS failure_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_provider_ref
    ON public.withdrawal_requests(provider_ref)
    WHERE provider_ref IS NOT NULL;

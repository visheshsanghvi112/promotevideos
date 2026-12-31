-- ==============================================================================
-- Velo Production Observability — Auth/Login Events & System Error Logs
-- Strictly server-side (service_role) append-only tables; RLS enabled with zero
-- anon/authenticated direct access so private IP/UA logs never leak.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.auth_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    email_masked TEXT,
    event_type TEXT NOT NULL CHECK (event_type IN (
        'login_success',
        'login_failed',
        'signup_success',
        'signup_failed',
        'magic_link_sent',
        'oauth_started',
        'oauth_callback_success',
        'oauth_callback_failed',
        'logout',
        'onboarding_completed',
        'password_updated',
        'role_denied'
    )),
    provider TEXT,
    ip_address TEXT,
    user_agent TEXT,
    country_code TEXT,
    error_message TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_events_created_at ON public.auth_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_events_user ON public.auth_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_auth_events_type ON public.auth_events(event_type, created_at DESC);

ALTER TABLE public.auth_events ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.system_error_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    severity TEXT NOT NULL DEFAULT 'error' CHECK (severity IN ('info', 'warn', 'error', 'critical')),
    source TEXT NOT NULL DEFAULT 'server' CHECK (source IN ('server', 'client', 'webhook', 'cron', 'api')),
    route TEXT,
    message TEXT NOT NULL,
    digest TEXT,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_system_error_logs_created_at ON public.system_error_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_error_logs_user ON public.system_error_logs(user_id);

ALTER TABLE public.system_error_logs ENABLE ROW LEVEL SECURITY;

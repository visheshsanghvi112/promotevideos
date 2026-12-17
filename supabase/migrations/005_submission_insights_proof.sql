-- ==============================================================================
-- Velo Prototype — Social Insights Proof & Manual View Verification Metadata
-- ==============================================================================

ALTER TABLE public.content_submissions
    ADD COLUMN IF NOT EXISTS proof_screenshot_url TEXT,
    ADD COLUMN IF NOT EXISTS reported_views BIGINT NOT NULL DEFAULT 0 CHECK (reported_views >= 0),
    ADD COLUMN IF NOT EXISTS reported_likes BIGINT NOT NULL DEFAULT 0 CHECK (reported_likes >= 0),
    ADD COLUMN IF NOT EXISTS reported_comments BIGINT NOT NULL DEFAULT 0 CHECK (reported_comments >= 0),
    ADD COLUMN IF NOT EXISTS verification_method TEXT NOT NULL DEFAULT 'pending'
        CHECK (verification_method IN ('pending', 'youtube_api', 'manual_proof', 'instagram_graph', 'simulated_test')),
    ADD COLUMN IF NOT EXISTS proof_updated_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_submissions_last_verified_by
    ON public.content_submissions(last_verified_by)
    WHERE last_verified_by IS NOT NULL;

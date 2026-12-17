-- ==============================================================================
-- Velo Platform — Bookmarks, Attribution Tracking Links, Drafts & Account Lifecycle
-- ==============================================================================

-- 1. Campaign Bookmarks (Saved Campaigns)
CREATE TABLE IF NOT EXISTS public.campaign_bookmarks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, campaign_id)
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON public.campaign_bookmarks(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_campaign ON public.campaign_bookmarks(campaign_id);

ALTER TABLE public.campaign_bookmarks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own bookmarks" ON public.campaign_bookmarks;
CREATE POLICY "Users manage own bookmarks" ON public.campaign_bookmarks
    FOR ALL TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

-- 2. Creator UTM Tracking Links & Click Attribution
CREATE TABLE IF NOT EXISTS public.tracking_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    destination_url TEXT NOT NULL,
    clicks_count BIGINT NOT NULL DEFAULT 0 CHECK (clicks_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (campaign_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_tracking_links_campaign ON public.tracking_links(campaign_id);
CREATE INDEX IF NOT EXISTS idx_tracking_links_user ON public.tracking_links(user_id);

ALTER TABLE public.tracking_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Creators and org reviewers read tracking links" ON public.tracking_links;
CREATE POLICY "Creators and org reviewers read tracking links" ON public.tracking_links
    FOR SELECT TO authenticated
    USING (
        (select auth.uid()) = user_id
        OR EXISTS (
            SELECT 1 FROM public.campaigns c
            JOIN public.org_members m ON m.org_id = c.org_id
            WHERE c.id = tracking_links.campaign_id AND m.user_id = (select auth.uid())
        )
    );

CREATE TABLE IF NOT EXISTS public.tracking_clicks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    link_id UUID NOT NULL REFERENCES public.tracking_links(id) ON DELETE CASCADE,
    referrer TEXT,
    user_agent_family TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tracking_clicks_link ON public.tracking_clicks(link_id, created_at DESC);

ALTER TABLE public.tracking_clicks ENABLE ROW LEVEL SECURITY;

-- 3. Pre-Publication Draft Flag & Profile Soft-Deletion Grace Period
ALTER TABLE public.campaigns
    ADD COLUMN IF NOT EXISTS require_draft_approval BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS destination_url TEXT;

ALTER TABLE public.content_submissions
    ADD COLUMN IF NOT EXISTS draft_video_url TEXT;

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS deletion_requested_at TIMESTAMPTZ;

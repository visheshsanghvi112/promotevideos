import { AppShell } from "@/components/app-shell";
import { CampaignsExplorer } from "@/components/campaigns-explorer";
import { getViewerSession, listPublicCampaigns } from "@/lib/data-service";
import { DEMO_CAMPAIGNS } from "@/lib/demo-data";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const [session, campaigns] = await Promise.all([
    getViewerSession(),
    listPublicCampaigns(),
  ]);

  let bookmarkedIds: string[] = [];
  let connectedAccounts: { platform: string; followers_count: number }[] = [];

  if (session.user && session.mode === "live") {
    const supabase = await createServerSupabase();
    if (supabase) {
      const [{ data: bookmarks }, { data: socials }] = await Promise.all([
        supabase
          .from("campaign_bookmarks")
          .select("campaign_id")
          .eq("user_id", session.user.id),
        supabase
          .from("social_accounts")
          .select("platform, followers_count")
          .eq("user_id", session.user.id)
          .eq("status", "verified"),
      ]);
      bookmarkedIds = (bookmarks ?? []).map((b) => b.campaign_id);
      connectedAccounts = socials ?? [];
    }
  }

  return (
    <AppShell session={session}>
      <CampaignsExplorer
        initialCampaigns={campaigns.length > 0 ? campaigns : DEMO_CAMPAIGNS}
        initialBookmarkedIds={bookmarkedIds}
        connectedAccounts={connectedAccounts}
        isLoggedIn={Boolean(session.user)}
      />
    </AppShell>
  );
}

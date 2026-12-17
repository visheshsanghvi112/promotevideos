import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { BrandModerationClient } from "@/components/brand-moderation-client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getViewerSession } from "@/lib/data-service";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function BrandCampaignManagePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getViewerSession();

  if (!session.user || session.mode !== "live") {
    return (
      <AppShell session={session}>
        <Card className="p-8 text-center">
          <p className="text-sm font-medium">Sign in to moderate campaign submissions.</p>
          <Link href="/auth" className="mt-4 inline-block">
            <Button>Sign in</Button>
          </Link>
        </Card>
      </AppShell>
    );
  }

  const admin = createAdminSupabase();
  if (!admin) notFound();

  const [{ data: campaign }, { data: submissions }] = await Promise.all([
    admin
      .from("campaigns")
      .select("*, campaign_budgets(funded_pool_minor, remaining_pool_minor, accrued_minor)")
      .eq("id", id)
      .single(),
    admin
      .from("content_submissions")
      .select("id, platform, post_url, title, status, current_views, accrued_minor, rejection_reason, profiles(username), social_accounts(handle)")
      .eq("campaign_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (!campaign) notFound();

  const budget = Array.isArray(campaign.campaign_budgets)
    ? campaign.campaign_budgets[0]
    : campaign.campaign_budgets;

  return (
    <AppShell session={session}>
      <BrandModerationClient
        campaign={{
          id: campaign.id,
          title: campaign.title,
          status: campaign.status,
          fundedPoolMinor: Number(budget?.funded_pool_minor ?? 0),
          remainingPoolMinor: Number(budget?.remaining_pool_minor ?? 0),
          accruedMinor: Number(budget?.accrued_minor ?? 0),
        }}
        razorpayReady={session.envStatus.razorpayTest}
        submissions={(submissions ?? []).map((s) => {
          const prof = Array.isArray(s.profiles) ? s.profiles[0] : s.profiles;
          const soc = Array.isArray(s.social_accounts) ? s.social_accounts[0] : s.social_accounts;
          return {
            id: s.id,
            platform: s.platform,
            postUrl: s.post_url,
            title: s.title ?? "Clip submission",
            status: s.status,
            currentViews: Number(s.current_views ?? 0),
            accruedMinor: Number(s.accrued_minor ?? 0),
            rejectionReason: s.rejection_reason,
            creatorUsername: prof?.username ?? "creator",
            socialHandle: soc?.handle ?? "@page",
          };
        })}
      />
    </AppShell>
  );
}

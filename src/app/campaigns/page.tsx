import { AppShell } from "@/components/app-shell";
import { CampaignsExplorer } from "@/components/campaigns-explorer";
import { getViewerSession, listPublicCampaigns } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function CampaignsPage() {
  const [session, campaigns] = await Promise.all([
    getViewerSession(),
    listPublicCampaigns(),
  ]);

  return (
    <AppShell session={session}>
      <CampaignsExplorer initialCampaigns={campaigns} />
    </AppShell>
  );
}

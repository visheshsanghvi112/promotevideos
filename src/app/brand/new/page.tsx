import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { BrandWizardClient } from "@/components/brand-wizard-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function NewCampaignPage() {
  const session = await getViewerSession();

  return (
    <AppShell session={session}>
      {!session.user ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium">Sign in to launch and fund a campaign with Razorpay Test Mode.</p>
          <Link href="/auth?tab=register" className="mt-4 inline-block">
            <Button>Sign in</Button>
          </Link>
        </Card>
      ) : (
        <BrandWizardClient razorpayReady={session.envStatus.razorpayTest} />
      )}
    </AppShell>
  );
}

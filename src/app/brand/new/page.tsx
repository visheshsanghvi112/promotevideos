import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { BrandWizardClient } from "@/components/brand-wizard-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { RoleRestrictedCard } from "@/components/ui/role-restricted-card";
import { getViewerSession } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function NewCampaignPage() {
  const session = await getViewerSession();

  if (session.user && !session.user.onboardingCompleted) {
    redirect("/onboarding");
  }

  if (session.user && session.user.role === "creator") {
    return (
      <AppShell session={session}>
        <RoleRestrictedCard requiredRole="brand" currentRole="creator" />
      </AppShell>
    );
  }

  return (
    <AppShell session={session}>
      {!session.user ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium">Sign in with a Brand account to launch and fund a campaign via Razorpay Checkout.</p>
          <Link href="/auth?tab=register" className="mt-4 inline-block">
            <Button>Sign in as Brand</Button>
          </Link>
        </Card>
      ) : (
        <BrandWizardClient razorpayReady={session.envStatus.razorpayTest} />
      )}
    </AppShell>
  );
}

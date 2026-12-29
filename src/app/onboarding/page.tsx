import { redirect } from "next/navigation";
import { OnboardingClient } from "@/components/onboarding-client";
import { getViewerSession } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const session = await getViewerSession();

  if (!session.user) {
    redirect("/auth");
  }

  if (session.user.onboardingCompleted) {
    redirect(session.user.role === "brand" ? "/brand" : session.user.role === "admin" ? "/admin" : "/");
  }

  return (
    <OnboardingClient
      displayName={session.user.displayName}
      email={session.user.email}
    />
  );
}

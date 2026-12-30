import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { SettingsClient } from "@/components/settings-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";
import { createAdminSupabase, createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getViewerSession();

  if (session.user && !session.user.onboardingCompleted) {
    redirect("/onboarding");
  }

  let socialAccounts: {
    id: string;
    platform: string;
    handle: string;
    profile_url: string;
    followers_count: number;
    verification_code: string | null;
    status: string;
  }[] = [];

  let brandOrg: {
    name: string;
    website_url: string | null;
    gstin: string | null;
    billing_address: string | null;
    kyb_status?: string;
  } | null = null;

  let referralSummary = {
    referredCount: 0,
    pendingBonusMinor: 0,
    creditedBonusMinor: 0,
  };

  let latestVerificationStatus: string | null = null;

  if (session.user && session.mode === "live") {
    const supabase = await createServerSupabase();
    const admin = createAdminSupabase();

    if (admin) {
      const [{ data: latestVer }, { count: refCount }, { data: refRewards }] = await Promise.all([
        admin
          .from("verification_requests")
          .select("status")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        admin
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("referred_by_user_id", session.user.id),
        admin
          .from("referral_rewards")
          .select("status, bonus_minor")
          .eq("referrer_id", session.user.id),
      ]);

      latestVerificationStatus = latestVer?.status ?? null;
      referralSummary = {
        referredCount: refCount ?? 0,
        pendingBonusMinor: (refRewards ?? [])
          .filter((r) => r.status === "pending")
          .reduce((s, r) => s + Number(r.bonus_minor ?? 0), 0),
        creditedBonusMinor: (refRewards ?? [])
          .filter((r) => r.status === "credited")
          .reduce((s, r) => s + Number(r.bonus_minor ?? 0), 0),
      };
    }

    if (session.user.role !== "brand" && supabase) {
      const { data } = await supabase
        .from("social_accounts")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false });
      socialAccounts = (data ?? []).map((a) => ({
        ...a,
        followers_count: Number(a.followers_count ?? 0),
      }));
    } else if (session.user.role === "brand" && admin) {
      const { data: mem } = await admin
        .from("org_members")
        .select("organizations(name, website_url, gstin, billing_address, kyb_status)")
        .eq("user_id", session.user.id)
        .limit(1)
        .maybeSingle();
      const org = mem ? (Array.isArray(mem.organizations) ? mem.organizations[0] : mem.organizations) : null;
      if (org) {
        brandOrg = {
          name: org.name ?? "",
          website_url: org.website_url ?? null,
          gstin: org.gstin ?? null,
          billing_address: org.billing_address ?? null,
          kyb_status: org.kyb_status ?? "unverified",
        };
      }
    }
  }

  return (
    <AppShell session={session}>
      {!session.user ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium">Sign in to manage your workspace settings.</p>
          <Link href="/auth" className="mt-4 inline-block">
            <Button>Sign in</Button>
          </Link>
        </Card>
      ) : (
        <SettingsClient
          user={session.user}
          socialAccounts={socialAccounts}
          brandOrg={brandOrg}
          referralSummary={referralSummary}
          latestVerificationStatus={latestVerificationStatus}
        />
      )}
    </AppShell>
  );
}

import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { SettingsClient } from "@/components/settings-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getViewerSession();

  let socialAccounts: {
    id: string;
    platform: string;
    handle: string;
    profile_url: string;
    followers_count: number;
    verification_code: string | null;
    status: string;
  }[] = [];

  if (session.user && session.mode === "live") {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase
        .from("social_accounts")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false });
      socialAccounts = (data ?? []).map((a) => ({
        ...a,
        followers_count: Number(a.followers_count ?? 0),
      }));
    }
  }

  return (
    <AppShell session={session}>
      {!session.user ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium">Sign in to manage your profile and connected social pages.</p>
          <Link href="/auth" className="mt-4 inline-block">
            <Button>Sign in</Button>
          </Link>
        </Card>
      ) : (
        <SettingsClient user={session.user} socialAccounts={socialAccounts} />
      )}
    </AppShell>
  );
}

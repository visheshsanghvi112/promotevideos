import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { SupportClient } from "@/components/support-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const session = await getViewerSession();

  if (session.user && !session.user.onboardingCompleted) {
    redirect("/onboarding");
  }

  let tickets: {
    id: string;
    category: string;
    subject: string;
    message: string;
    status: string;
    admin_response: string | null;
    created_at: string;
  }[] = [];

  if (session.user && session.mode === "live") {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase
        .from("support_tickets")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .limit(25);
      tickets = data ?? [];
    }
  }

  return (
    <AppShell session={session}>
      {!session.user ? (
        <Card className="mx-auto max-w-md p-8 text-center">
          <p className="text-sm font-medium">Sign in to open or track support &amp; dispute tickets.</p>
          <Link href="/auth" className="mt-4 inline-block">
            <Button>Sign in</Button>
          </Link>
        </Card>
      ) : (
        <SupportClient tickets={tickets} />
      )}
    </AppShell>
  );
}

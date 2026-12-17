import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { WalletClient } from "@/components/wallet-client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getViewerSession } from "@/lib/data-service";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function WalletPage() {
  const session = await getViewerSession();

  let withdrawals: {
    id: string;
    amount_minor: number;
    rail: string;
    destination_masked: string;
    status: string;
    provider_ref: string | null;
    created_at: string;
  }[] = [];

  if (session.user && session.mode === "live") {
    const supabase = await createServerSupabase();
    if (supabase) {
      const { data } = await supabase
        .from("withdrawal_requests")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false });
      withdrawals = (data ?? []).map((w) => ({
        ...w,
        amount_minor: Number(w.amount_minor ?? 0),
      }));
    }
  }

  return (
    <AppShell session={session}>
      {!session.user ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium">Sign in to inspect your double-entry wallet and payout options.</p>
          <Link href="/auth" className="mt-4 inline-block">
            <Button>Sign in</Button>
          </Link>
        </Card>
      ) : (
        <WalletClient
          username={session.user.username}
          wallet={session.wallet}
          defaultUpi={session.user.upiId ?? ""}
          withdrawals={withdrawals}
        />
      )}
    </AppShell>
  );
}

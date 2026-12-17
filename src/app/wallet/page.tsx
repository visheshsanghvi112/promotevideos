import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { WalletClient } from "@/components/wallet-client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getViewerSession } from "@/lib/data-service";
import { createAdminSupabase, createServerSupabase } from "@/lib/supabase/server";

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

  let ledgerHistory: {
    id: string;
    direction: "debit" | "credit";
    amount_minor: number;
    bucket: string;
    tx_type: string;
    description: string;
    created_at: string;
  }[] = [];

  if (session.user && session.mode === "live") {
    const supabase = await createServerSupabase();
    const admin = createAdminSupabase();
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

    if (admin) {
      const { data: userWallets } = await admin
        .from("wallet_accounts")
        .select("id, bucket")
        .eq("owner_type", "user")
        .eq("owner_id", session.user.id);

      const walletBucketById = new Map<string, string>(
        (userWallets ?? []).map((w) => [w.id, w.bucket])
      );
      const walletIds = Array.from(walletBucketById.keys());

      if (walletIds.length > 0) {
        const { data: entries } = await admin
          .from("ledger_entries")
          .select("id, wallet_account_id, direction, amount_minor, created_at, ledger_transactions(tx_type, description)")
          .in("wallet_account_id", walletIds)
          .order("created_at", { ascending: false })
          .limit(60);

        ledgerHistory = (entries ?? []).map((e) => {
          const tx = Array.isArray(e.ledger_transactions)
            ? e.ledger_transactions[0]
            : e.ledger_transactions;
          return {
            id: e.id,
            direction: e.direction as "debit" | "credit",
            amount_minor: Number(e.amount_minor ?? 0),
            bucket: walletBucketById.get(e.wallet_account_id) ?? "wallet",
            tx_type: tx?.tx_type ?? "adjustment",
            description: tx?.description ?? "Ledger journal entry",
            created_at: e.created_at,
          };
        });
      }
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
          ledgerHistory={ledgerHistory}
        />
      )}
    </AppShell>
  );
}

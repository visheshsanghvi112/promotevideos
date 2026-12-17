"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, RefreshCw, ShieldCheck } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";

export function AdminOpsClient({
  isAdminRole,
  reconciliation,
  withdrawals,
  pendingBalances,
}: {
  isAdminRole: boolean;
  reconciliation: {
    totalDebitsMinor: number;
    totalCreditsMinor: number;
    balanced: boolean;
    entryCount: number;
  };
  withdrawals: {
    id: string;
    amount_minor: number;
    rail: string;
    destination_masked: string;
    status: string;
    username: string;
  }[];
  pendingBalances: {
    userId: string;
    username: string;
    balanceMinor: number;
  }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function runAction(payload: Record<string, unknown>, key: string, msg: string) {
    setBusy(key);
    try {
      const res = await fetch("/api/admin/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Action failed");
        return;
      }
      toast.success(msg);
      router.refresh();
    } catch {
      toast.error("Action failed");
    } finally {
      setBusy(null);
    }
  }

  async function syncAll() {
    setBusy("sync_all");
    try {
      const res = await fetch("/api/cron/sync-views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Synced ${data.synced} submission(s).`);
      router.refresh();
    } catch {
      toast.error("Sync failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin Operations &amp; Ledger</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Double-entry invariant monitoring, hold releases, and withdrawal settlement testing.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={syncAll} disabled={busy === "sync_all"}>
          <RefreshCw className="h-3.5 w-3.5" />
          Run Global View Sync
        </Button>
      </div>

      {!isAdminRole && (
        <Card className="border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)] p-4 text-xs text-[var(--status-warning)]">
          Switch the top-bar workspace toggle to <strong>Admin</strong> to execute hold releases and withdrawal settlements.
        </Card>
      )}

      {/* Double-Entry Reconciliation Banner */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-[var(--status-positive)]" />
            <div>
              <h2 className="text-base font-semibold">Double-Entry Ledger Reconciliation</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {reconciliation.entryCount} immutable journal entries verified
              </p>
            </div>
          </div>
          <Badge tone={reconciliation.balanced ? "positive" : "danger"}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            {reconciliation.balanced ? "Balanced (Debits == Credits)" : "MISMATCH DETECTED"}
          </Badge>
        </div>

        <div className="mt-4 grid gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
          <div>
            <span className="text-xs text-[var(--text-secondary)]">Total Ledger Debits</span>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {formatMoney(reconciliation.totalDebitsMinor, "INR")}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--text-secondary)]">Total Ledger Credits</span>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {formatMoney(reconciliation.totalCreditsMinor, "INR")}
            </p>
          </div>
        </div>
      </Card>

      {/* Pending Holds Ready to Release */}
      <Card className="p-6">
        <h2 className="mb-4 text-base font-semibold">Creator Pending Holds ({pendingBalances.length})</h2>
        {pendingBalances.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No pending balances awaiting release.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {pendingBalances.map((p) => (
              <div key={p.userId} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <span className="font-semibold">{p.username}</span>
                  <span className="ml-3 tabular-nums text-[var(--text-secondary)]">
                    {formatMoney(p.balanceMinor, "INR")} in T+7 hold
                  </span>
                </div>
                <Button
                  size="sm"
                  disabled={!isAdminRole || busy === p.userId}
                  onClick={() =>
                    runAction(
                      { action: "release_pending", userId: p.userId, amountMinor: p.balanceMinor },
                      p.userId,
                      "Released pending balance to Available."
                    )
                  }
                >
                  Release Hold → Available
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Withdrawal Queue */}
      <Card className="p-6">
        <h2 className="mb-4 text-base font-semibold">Withdrawal Settlement Queue ({withdrawals.length})</h2>
        {withdrawals.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No withdrawal requests yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {withdrawals.map((w) => (
              <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <span className="font-semibold">{w.username}</span>
                  <span className="ml-2 text-xs uppercase text-[var(--text-secondary)]">
                    {w.rail} · {w.destination_masked}
                  </span>
                  <p className="text-xs font-semibold tabular-nums">
                    {formatMoney(w.amount_minor, "INR")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      w.status === "settled"
                        ? "positive"
                        : w.status === "failed"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {w.status.replace("_", " ")}
                  </Badge>
                  {w.status === "pending_approval" && (
                    <>
                      <Button
                        size="sm"
                        disabled={!isAdminRole || busy === w.id}
                        onClick={() =>
                          runAction(
                            { action: "finalize_withdrawal", withdrawalId: w.id, outcome: "settled" },
                            w.id,
                            "Withdrawal marked Settled."
                          )
                        }
                      >
                        Settle Test Payout
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={!isAdminRole || busy === w.id}
                        onClick={() =>
                          runAction(
                            { action: "finalize_withdrawal", withdrawalId: w.id, outcome: "failed" },
                            w.id,
                            "Simulated failure — funds reverted to Available."
                          )
                        }
                      >
                        Simulate Fail &amp; Revert
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

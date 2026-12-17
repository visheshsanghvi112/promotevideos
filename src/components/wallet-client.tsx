"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowDownToLine, CheckCircle2, Clock, Lock, Share2, ShieldAlert } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { RevenueCardModal } from "./revenue-card-modal";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";

export function WalletClient({
  username,
  wallet,
  defaultUpi,
  withdrawals,
}: {
  username: string;
  wallet: {
    currency: "INR";
    availableMinor: number;
    pendingMinor: number;
    reservedMinor: number;
    clearingMinor: number;
  };
  defaultUpi: string;
  withdrawals: {
    id: string;
    amount_minor: number;
    rail: string;
    destination_masked: string;
    status: string;
    provider_ref: string | null;
    created_at: string;
  }[];
}) {
  const router = useRouter();
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showShareCard, setShowShareCard] = useState(false);
  const [rail, setRail] = useState<"upi" | "bank_imps" | "usdc_test">("upi");
  const [destination, setDestination] = useState(defaultUpi);
  const [amountInr, setAmountInr] = useState("500");
  const [submitting, setSubmitting] = useState(false);

  const minWithdrawMinor = 50000; // ₹500
  const canWithdraw = wallet.availableMinor >= minWithdrawMinor;

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    if (!canWithdraw) {
      toast.error("Minimum withdrawal balance is ₹500.00");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountInr: Number(amountInr),
          rail,
          destination,
          idempotencyKey: `wd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Withdrawal request failed");
        return;
      }
      toast.success("Withdrawal locked and queued for admin settlement.");
      setShowWithdraw(false);
      router.refresh();
    } catch {
      toast.error("Withdrawal failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Wallet &amp; Payouts</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Segregated integer-minor-unit balances backed by PostgreSQL double-entry ledger.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setShowShareCard(true)}>
            <Share2 className="h-4 w-4" />
            Revenue Card
          </Button>
          {/* Always clickable so creators can inspect minimum ₹500 threshold & rails even at ₹0 */}
          <Button variant="primary" onClick={() => setShowWithdraw(!showWithdraw)}>
            <ArrowDownToLine className="h-4 w-4" />
            Withdraw funds
          </Button>
        </div>
      </div>

      {/* 4 Segregated Balance Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Available to withdraw</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--status-positive)]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {formatMoney(wallet.availableMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Min withdrawal ₹500.00</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Pending hold (T+7)</span>
            <Clock className="h-4 w-4 text-[var(--status-warning)]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {formatMoney(wallet.pendingMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Releases after verification hold</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>In withdrawal clearing</span>
            <Lock className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {formatMoney(wallet.clearingMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Locked pending rail settlement</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Reserved / disputed</span>
            <ShieldAlert className="h-4 w-4 text-[var(--text-secondary)]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {formatMoney(wallet.reservedMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Held if review flagged</p>
        </Card>
      </div>

      {/* Unlocked Withdraw Panel */}
      {showWithdraw && (
        <Card className="p-6">
          <h2 className="text-base font-semibold">Request Payout</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Zero platform withdrawal fees. Minimum withdrawal is ₹500.00. In prototype mode, requests appear in Admin Ops for instant settlement or failure-revert testing.
          </p>

          <form onSubmit={handleWithdraw} className="mt-4 grid gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Payout Rail
              </label>
              <select
                value={rail}
                onChange={(e) => setRail(e.target.value as typeof rail)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
              >
                <option value="upi">UPI (RazorpayX Test)</option>
                <option value="bank_imps">Bank IMPS (India)</option>
                <option value="usdc_test">Solana USDC (Testnet)</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                {rail === "upi" ? "UPI ID" : rail === "bank_imps" ? "Account / IFSC" : "Solana Address"}
              </label>
              <input
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder={rail === "upi" ? "name@okaxis" : "Destination"}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Amount (INR)
              </label>
              <input
                type="number"
                min={500}
                step={1}
                required
                value={amountInr}
                onChange={(e) => setAmountInr(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums"
              />
            </div>

            <div className="flex items-center justify-between gap-3 sm:col-span-3">
              <span className="text-xs text-[var(--text-secondary)]">
                {canWithdraw
                  ? `Ready to lock up to ${formatMoney(wallet.availableMinor, "INR")}.`
                  : "Available balance is below ₹500.00—run View Sync & release pending hold in Admin Ops to test."}
              </span>
              <Button type="submit" disabled={!canWithdraw || submitting}>
                {submitting ? "Locking..." : "Submit withdrawal request"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Withdrawal History */}
      <Card className="p-6">
        <h2 className="mb-4 text-base font-semibold">Withdrawal History</h2>
        {withdrawals.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No withdrawals yet. Your UPI, bank, and testnet payout requests will appear here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2 pr-4 font-medium">Rail</th>
                  <th className="py-2 pr-4 font-medium">Destination</th>
                  <th className="py-2 pr-4 font-medium text-right">Amount</th>
                  <th className="py-2 pr-4 font-medium">Reference</th>
                  <th className="py-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {withdrawals.map((w) => (
                  <tr key={w.id}>
                    <td className="py-3 pr-4 uppercase text-xs font-medium">{w.rail}</td>
                    <td className="py-3 pr-4 text-xs text-[var(--text-secondary)]">{w.destination_masked}</td>
                    <td className="py-3 pr-4 text-right font-semibold tabular-nums">
                      {formatMoney(w.amount_minor, "INR")}
                    </td>
                    <td className="py-3 pr-4 text-xs text-[var(--text-secondary)]">
                      {w.provider_ref ?? "Awaiting approval"}
                    </td>
                    <td className="py-3 text-right">
                      <Badge
                        tone={
                          w.status === "settled"
                            ? "positive"
                            : w.status === "failed" || w.status === "rejected"
                            ? "danger"
                            : "warning"
                        }
                      >
                        {w.status.replace("_", " ")}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <RevenueCardModal
        open={showShareCard}
        onClose={() => setShowShareCard(false)}
        username={username}
        lifetimeMinor={wallet.availableMinor + wallet.pendingMinor + wallet.clearingMinor}
        availableMinor={wallet.availableMinor}
      />
    </div>
  );
}

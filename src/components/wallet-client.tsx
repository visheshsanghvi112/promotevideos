"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowDownToLine,
  Building2,
  CheckCircle2,
  Clock,
  Coins,
  Lock,
  Share2,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { formatMoney } from "@/lib/format";
import { RevenueCardModal } from "./revenue-card-modal";
import { Button, cn } from "./ui/button";
import { Badge, Card } from "./ui/card";

const PAYOUT_RAILS = [
  {
    id: "upi",
    label: "UPI Instant",
    sub: "RazorpayX Test Rail · ₹0 fee",
    placeholder: "name@okaxis",
    icon: Smartphone,
  },
  {
    id: "bank_imps",
    label: "Bank IMPS",
    sub: "Indian Bank Account / IFSC",
    placeholder: "Acct · IFSC",
    icon: Building2,
  },
  {
    id: "usdc_test",
    label: "Solana USDC",
    sub: "Testnet settlement",
    placeholder: "Solana wallet address",
    icon: Coins,
  },
] as const;

export function WalletClient({
  username,
  wallet,
  defaultUpi,
  withdrawals,
  ledgerHistory = [],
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
  ledgerHistory?: {
    id: string;
    direction: "debit" | "credit";
    amount_minor: number;
    bucket: string;
    tx_type: string;
    description: string;
    created_at: string;
  }[];
}) {
  const router = useRouter();
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [showShareCard, setShowShareCard] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState<
    "all" | "accrual" | "release" | "withdrawal" | "clawback"
  >("all");
  const [rail, setRail] = useState<"upi" | "bank_imps" | "usdc_test">("upi");
  const [destination, setDestination] = useState(defaultUpi);
  const [amountInr, setAmountInr] = useState("500");
  const [submitting, setSubmitting] = useState(false);

  const minWithdrawMinor = 50000; // ₹500
  const canWithdraw = wallet.availableMinor >= minWithdrawMinor;
  const totalAccountMinor =
    wallet.availableMinor + wallet.pendingMinor + wallet.clearingMinor + wallet.reservedMinor;

  const pctOf = (v: number) =>
    totalAccountMinor > 0 ? Math.max(v > 0 ? 4 : 0, Math.round((v / totalAccountMinor) * 100)) : 0;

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
      {/* Titanium Obsidian Wallet Balance Hero Card */}
      <div
        className="relative overflow-hidden rounded-3xl border border-white/10 p-6 text-white shadow-xl sm:p-8"
        style={{
          background:
            "radial-gradient(85% 70% at 90% 0%, rgba(59, 130, 246, 0.25) 0%, transparent 60%), radial-gradient(70% 60% at 0% 100%, rgba(16, 185, 129, 0.16) 0%, transparent 55%), #0B0E17",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Velo Treasury · @{username}
            </div>
            <p className="mt-4 text-xs font-medium text-slate-400">Total Creator Balance</p>
            <p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums text-white sm:text-5xl">
              {formatMoney(totalAccountMinor, "INR")}
            </p>
            <p className="mt-2 text-xs text-slate-300">
              Available now:{" "}
              <strong className="text-emerald-400 tabular-nums">
                {formatMoney(wallet.availableMinor, "INR")}
              </strong>{" "}
              · PostgreSQL Double-Entry Ledger
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setShowShareCard(true)}
              className="border-white/20 bg-white/[0.07] text-white hover:bg-white/[0.14] hover:border-white/30"
            >
              <Share2 className="h-4 w-4" />
              Revenue Card
            </Button>
            <Button variant="primary" onClick={() => setShowWithdraw(!showWithdraw)}>
              <ArrowDownToLine className="h-4 w-4" />
              {showWithdraw ? "Close Payout" : "Withdraw funds"}
            </Button>
          </div>
        </div>

        {/* Multi-Bucket Allocation Bar */}
        <div className="mt-6 space-y-2 border-t border-white/10 pt-5">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            {wallet.availableMinor > 0 && (
              <div
                className="h-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${pctOf(wallet.availableMinor)}%` }}
              />
            )}
            {wallet.pendingMinor > 0 && (
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${pctOf(wallet.pendingMinor)}%` }}
              />
            )}
            {wallet.clearingMinor > 0 && (
              <div
                className="h-full bg-blue-400 transition-all duration-300"
                style={{ width: `${pctOf(wallet.clearingMinor)}%` }}
              />
            )}
            {wallet.reservedMinor > 0 && (
              <div
                className="h-full bg-slate-400 transition-all duration-300"
                style={{ width: `${pctOf(wallet.reservedMinor)}%` }}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Available ({formatMoney(wallet.availableMinor, "INR")})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Pending T+7 ({formatMoney(wallet.pendingMinor, "INR")})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-400" />
              Clearing ({formatMoney(wallet.clearingMinor, "INR")})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-400" />
              Reserved ({formatMoney(wallet.reservedMinor, "INR")})
            </span>
          </div>
        </div>
      </div>

      {/* Segmented Balance Bucket Bar (Unified Ledger Strip) */}
      <Card className="grid divide-y divide-[var(--border-hairline)] overflow-hidden p-0 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Available to withdraw</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--status-positive)]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {formatMoney(wallet.availableMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Min withdrawal ₹500.00</p>
        </div>

        <div className="p-5 sm:border-l sm:border-[var(--border-hairline)] lg:border-l-0">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Pending hold (T+7)</span>
            <Clock className="h-4 w-4 text-[var(--status-warning)]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {formatMoney(wallet.pendingMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Releases after verification hold</p>
        </div>

        <div className="p-5 sm:border-t sm:border-[var(--border-hairline)] lg:border-t-0">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>In withdrawal clearing</span>
            <Lock className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {formatMoney(wallet.clearingMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Locked pending rail settlement</p>
        </div>

        <div className="p-5 sm:border-t sm:border-l sm:border-[var(--border-hairline)] lg:border-t-0 lg:border-l-0">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Reserved / disputed</span>
            <ShieldAlert className="h-4 w-4 text-[var(--text-secondary)]" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {formatMoney(wallet.reservedMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Held if review flagged</p>
        </div>
      </Card>

      {/* Tactile Rail Selector & Withdraw Panel */}
      {showWithdraw && (
        <Card className="p-6">
          <h2 className="text-base font-semibold">Select Payout Rail</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Zero platform withdrawal fees. Minimum withdrawal is ₹500.00. Requests lock funds atomically into clearing.
          </p>

          <form onSubmit={handleWithdraw} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {PAYOUT_RAILS.map((item) => {
                const Icon = item.icon;
                const active = rail === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRail(item.id)}
                    className={cn(
                      "flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all cursor-pointer",
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)]/8 shadow-2xs"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
                    )}
                  >
                    <span
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                        active
                          ? "bg-[var(--accent)] text-white"
                          : "bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{item.label}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{item.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="withdraw-destination" className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  {rail === "upi" ? "UPI ID" : rail === "bank_imps" ? "Account / IFSC" : "Solana Address"}
                </label>
                <input
                  id="withdraw-destination"
                  name="destination"
                  spellCheck={false}
                  autoCapitalize="none"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder={PAYOUT_RAILS.find((r) => r.id === rail)?.placeholder}
                  className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm focus:border-[var(--accent)]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="withdraw-amount" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Amount (INR)
                  </label>
                  <div className="flex items-center gap-1">
                    {[
                      { label: "₹500", val: "500" },
                      { label: "₹1K", val: "1000" },
                      { label: "₹5K", val: "5000" },
                      {
                        label: "Max",
                        val: String(Math.max(500, Math.floor(wallet.availableMinor / 100))),
                      },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setAmountInr(preset.val)}
                        className="cursor-pointer rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  id="withdraw-amount"
                  name="amountInr"
                  type="number"
                  inputMode="numeric"
                  min={500}
                  step={1}
                  required
                  value={amountInr}
                  onChange={(e) => setAmountInr(e.target.value)}
                  className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm tabular-nums focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-canvas)] px-4 py-3">
              <span className="text-xs text-[var(--text-secondary)]">
                {canWithdraw
                  ? `Ready to lock up to ${formatMoney(wallet.availableMinor, "INR")} · Fee: ₹0.00`
                  : "Available balance is below ₹500.00 — release a T+7 pending hold in Admin Ops to test payouts."}
              </span>
              <Button type="submit" disabled={!canWithdraw || submitting}>
                {submitting ? "Locking…" : "Submit withdrawal request"}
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
                    <td className="py-3 pr-4 font-mono text-xs text-[var(--text-secondary)]">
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

      {/* Immutable Double-Entry Ledger History */}
      <Card className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Transaction Ledger ({ledgerHistory.length})</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Every view accrual, T+7 hold release, withdrawal lock, and settlement recorded on your wallet buckets.
            </p>
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 text-xs">
            {(
              [
                { id: "all", label: "All" },
                { id: "accrual", label: "Accruals" },
                { id: "release", label: "Releases" },
                { id: "withdrawal", label: "Withdrawals" },
                { id: "clawback", label: "Adjustments" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLedgerFilter(f.id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 font-medium cursor-pointer transition-colors",
                  ledgerFilter === f.id
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const rows = ledgerHistory.filter((entry) => {
            if (ledgerFilter === "all") return true;
            if (ledgerFilter === "accrual") return entry.tx_type.includes("accrual");
            if (ledgerFilter === "release") return entry.tx_type.includes("release");
            if (ledgerFilter === "withdrawal") return entry.tx_type.includes("withdrawal");
            return entry.tx_type.includes("clawback") || entry.tx_type.includes("reversal");
          });
          if (rows.length === 0) {
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 py-2">
                <p className="text-sm text-[var(--text-secondary)]">
                  {ledgerHistory.length === 0
                    ? "No ledger entries yet. Accruals appear here automatically as views are verified."
                    : "No ledger entries match this filter."}
                </p>
                {ledgerHistory.length === 0 && (
                  <Link href="/campaigns">
                    <Button size="sm" variant="outline">
                      Explore active campaigns
                    </Button>
                  </Link>
                )}
              </div>
            );
          }
          return (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Date</th>
                    <th className="py-2 pr-4 font-medium">Event</th>
                    <th className="py-2 pr-4 font-medium">Bucket</th>
                    <th className="py-2 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {rows.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 pr-4 text-xs text-[var(--text-secondary)] tabular-nums">
                        {new Date(entry.created_at).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-4">
                        <p className="text-xs font-medium">{entry.description}</p>
                        <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                          {entry.tx_type}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge tone="neutral">{entry.bucket.replace("_", " ")}</Badge>
                      </td>
                      <td
                        className={cn(
                          "py-2.5 text-right text-xs font-semibold tabular-nums",
                          entry.direction === "credit"
                            ? "text-[var(--status-positive)]"
                            : "text-[var(--text-secondary)]"
                        )}
                      >
                        {entry.direction === "credit" ? "+" : "-"}
                        {formatMoney(entry.amount_minor, "INR")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}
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

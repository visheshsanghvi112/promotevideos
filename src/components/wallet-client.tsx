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
  Lock,
  Share2,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { formatMoney } from "@/lib/format";
import { RevenueCardModal } from "./revenue-card-modal";
import { Button, cn } from "./ui/button";
import { Badge, Card } from "./ui/card";
import { FieldLabel, Input } from "./ui/form";
import { PageHeader } from "./ui/page-header";

export function WalletClient({
  username,
  wallet,
  defaultUpi,
  razorpayXConfigured = false,
  withdrawals,
  ledgerHistory,
}: {
  username: string;
  wallet: {
    availableMinor: number;
    pendingMinor: number;
    reservedMinor: number;
    clearingMinor: number;
  };
  defaultUpi: string;
  razorpayXConfigured?: boolean;
  withdrawals: {
    id: string;
    amount_minor: number;
    rail: string;
    destination_masked: string;
    status: string;
    provider_ref: string | null;
    failure_reason: string | null;
    created_at: string;
  }[];
  ledgerHistory: {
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
  const [rail, setRail] = useState<"razorpay_upi" | "razorpay_imps">("razorpay_upi");
  const [upiOverride, setUpiOverride] = useState<string | null>(null);
  const [bankAccount, setBankAccount] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [amountInr, setAmountInr] = useState("500");
  const [submitting, setSubmitting] = useState(false);
  const [showWithdraw, setShowWithdraw] = useState(true);
  const [showShareCard, setShowShareCard] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState<
    "all" | "accrual" | "release" | "withdrawal" | "clawback"
  >("all");

  const destination = rail === "razorpay_upi" ? (upiOverride ?? defaultUpi) : bankAccount;

  const canWithdraw = wallet.availableMinor >= 50000;
  const totalBalanceMinor =
    wallet.availableMinor + wallet.pendingMinor + wallet.clearingMinor + wallet.reservedMinor;
  const pctOf = (v: number) =>
    totalBalanceMinor > 0 ? Math.max(2, Math.round((v / totalBalanceMinor) * 100)) : 0;

  async function handleWithdraw(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const idempotencyKey = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const res = await fetch("/api/wallet/withdraw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amountInr: Number(amountInr),
          rail,
          destination,
          ...(rail === "razorpay_imps" ? { ifsc } : {}),
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Withdrawal request failed");
        return;
      }
      toast.success(
        `Razorpay payout queued (${data.payout?.providerRef ?? "clearing"}). Funds locked safely.`
      );
      router.refresh();
    } catch {
      toast.error("Failed to connect to Razorpay payout service.");
    } finally {
      setSubmitting(false);
    }
  }

  const filteredLedger = ledgerHistory.filter((entry) => {
    if (ledgerFilter === "all") return true;
    if (ledgerFilter === "accrual") return entry.tx_type.includes("accrual");
    if (ledgerFilter === "release") return entry.tx_type.includes("release");
    if (ledgerFilter === "withdrawal") return entry.tx_type.includes("withdrawal");
    return entry.tx_type.includes("clawback") || entry.tx_type.includes("reversal");
  });

  const formatRailLabel = (r: string) => {
    if (r === "razorpay_upi" || r === "upi") return "Razorpay UPI";
    if (r === "razorpay_imps" || r === "bank_imps") return "Razorpay IMPS";
    return r.replace("_", " ");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Creator Wallet &amp; Razorpay Payouts"
        subtitle="Double-entry segregated balances with direct Razorpay withdrawals (0% creator payout fee)."
      />

      {/* Deep Obsidian Treasury Hero */}
      <div
        className="relative overflow-hidden rounded-3xl border border-white/10 p-5 text-white shadow-xl sm:p-8"
        style={{
          background:
            "radial-gradient(85% 70% at 10% 0%, rgba(59, 130, 246, 0.25) 0%, transparent 65%), radial-gradient(70% 60% at 95% 100%, rgba(16, 185, 129, 0.16) 0%, transparent 60%), #0B0E17",
        }}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Total Account Balance
            </p>
            <p className="font-display mt-1 text-3xl font-bold tracking-tight tabular-nums text-white sm:text-4xl">
              {formatMoney(totalBalanceMinor, "INR")}
            </p>
            <p className="mt-1.5 text-xs text-slate-300">
              @{username} · Settled directly through Razorpay
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowShareCard(true)}
              className="border-white/20 bg-white/[0.07] text-white hover:border-white/30 hover:bg-white/[0.14]"
            >
              <Share2 className="h-4 w-4" aria-hidden="true" />
              Revenue Card
            </Button>
            <Button size="sm" variant="primary" onClick={() => setShowWithdraw(!showWithdraw)}>
              <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
              {showWithdraw ? "Hide Payout Form" : "Withdraw via Razorpay"}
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

      {/* Unified Segmented Balance Strip */}
      <Card className="grid divide-y divide-[var(--border-hairline)] overflow-hidden p-0 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <div className="p-4 sm:p-5">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Available to withdraw</span>
            <CheckCircle2 className="h-4 w-4 text-[var(--status-positive)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {formatMoney(wallet.availableMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Min withdrawal ₹500.00</p>
        </div>

        <div className="p-4 sm:border-l sm:border-[var(--border-hairline)] sm:p-5 lg:border-l-0">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Pending hold (T+7)</span>
            <Clock className="h-4 w-4 text-[var(--status-warning)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {formatMoney(wallet.pendingMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Releases after verification hold</p>
        </div>

        <div className="p-4 sm:border-t sm:border-[var(--border-hairline)] sm:p-5 lg:border-t-0">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Razorpay clearing</span>
            <Lock className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {formatMoney(wallet.clearingMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Locked pending settlement</p>
        </div>

        <div className="p-4 sm:border-l sm:border-t sm:border-[var(--border-hairline)] sm:p-5 lg:border-l-0 lg:border-t-0">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Reserved / disputed</span>
            <ShieldAlert className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
            {formatMoney(wallet.reservedMinor, "INR")}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">Held if review flagged</p>
        </div>
      </Card>

      {/* Single Direct Razorpay Payout Panel */}
      {showWithdraw && (
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold">Withdraw Directly via Razorpay</h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {razorpayXConfigured
                  ? "RazorpayX Payouts API active — instant UPI/IMPS settlement (₹0 platform fee)."
                  : "Standard Checkout mode active — requests lock safely in clearing until RazorpayX account disbursal or operator settlement."}
              </p>
            </div>
            <div className="inline-flex shrink-0 self-start rounded-xl bg-[var(--bg-subtle)] p-1 text-xs">
              <button
                type="button"
                onClick={() => setRail("razorpay_upi")}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 font-medium transition-colors",
                  rail === "razorpay_upi"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                UPI ID
              </button>
              <button
                type="button"
                onClick={() => setRail("razorpay_imps")}
                className={cn(
                  "inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 font-medium transition-colors",
                  rail === "razorpay_imps"
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Bank IMPS
              </button>
            </div>
          </div>

          <form onSubmit={handleWithdraw} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <FieldLabel htmlFor="withdraw-destination">
                  {rail === "razorpay_upi" ? "UPI VPA Address" : "Bank Account Number"}
                </FieldLabel>
                <Input
                  id="withdraw-destination"
                  name="destination"
                  spellCheck={false}
                  autoCapitalize="none"
                  required
                  value={destination}
                  onChange={(e) => {
                    if (rail === "razorpay_upi") setUpiOverride(e.target.value);
                    else setBankAccount(e.target.value);
                  }}
                  placeholder={rail === "razorpay_upi" ? "name@okhdfcbank" : "112233445566"}
                />
              </div>

              {rail === "razorpay_imps" && (
                <div>
                  <FieldLabel htmlFor="withdraw-ifsc">IFSC Code</FieldLabel>
                  <Input
                    id="withdraw-ifsc"
                    name="ifsc"
                    spellCheck={false}
                    autoCapitalize="characters"
                    required
                    value={ifsc}
                    onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                    placeholder="HDFC0001234"
                  />
                </div>
              )}

              <div className={rail === "razorpay_upi" ? "sm:col-span-1 lg:col-span-2" : ""}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <FieldLabel htmlFor="withdraw-amount" className="mb-0">
                    Amount (INR)
                  </FieldLabel>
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
                        className="cursor-pointer rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  id="withdraw-amount"
                  name="amountInr"
                  prefixText="₹"
                  type="number"
                  inputMode="numeric"
                  min={500}
                  step={1}
                  required
                  value={amountInr}
                  onChange={(e) => setAmountInr(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl bg-[var(--bg-canvas)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-xs text-[var(--text-secondary)]">
                {canWithdraw
                  ? `Available to withdraw: ${formatMoney(wallet.availableMinor, "INR")} · Fee: ₹0.00`
                  : "Available balance is below ₹500.00 minimum threshold."}
              </span>
              <Button
                type="submit"
                disabled={!canWithdraw || submitting}
                className="w-full sm:w-auto"
              >
                {submitting ? "Processing via Razorpay…" : "Withdraw via Razorpay"}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Withdrawal History (Responsive: Cards on Mobile, Table on Desktop) */}
      <Card className="p-5 sm:p-6">
        <h2 className="mb-4 text-base font-semibold">Razorpay Payout History</h2>
        {withdrawals.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No payouts requested yet. Submitted Razorpay UPI and IMPS withdrawals appear here.
          </p>
        ) : (
          <>
            <div className="divide-y divide-[var(--border-hairline)] md:hidden">
              {withdrawals.map((w) => (
                <div key={w.id} className="space-y-1.5 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{formatRailLabel(w.rail)}</span>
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
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">{w.destination_masked}</span>
                    <span className="text-sm font-semibold tabular-nums">
                      {formatMoney(w.amount_minor, "INR")}
                    </span>
                  </div>
                  <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                    Ref: {w.provider_ref ?? "Queued"}
                  </p>
                  {w.failure_reason && (
                    <p className="text-[11px] text-[var(--status-danger)]">{w.failure_reason}</p>
                  )}
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Method</th>
                    <th className="py-2 pr-4 font-medium">Destination</th>
                    <th className="py-2 pr-4 text-right font-medium">Amount</th>
                    <th className="py-2 pr-4 font-medium">Razorpay Reference</th>
                    <th className="py-2 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {withdrawals.map((w) => (
                    <tr key={w.id}>
                      <td className="py-3 pr-4 text-xs font-medium">{formatRailLabel(w.rail)}</td>
                      <td className="py-3 pr-4 text-xs text-[var(--text-secondary)]">
                        {w.destination_masked}
                      </td>
                      <td className="py-3 pr-4 text-right font-semibold tabular-nums">
                        {formatMoney(w.amount_minor, "INR")}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-[var(--text-secondary)]">
                        <div>{w.provider_ref ?? "Queued"}</div>
                        {w.failure_reason && (
                          <div className="mt-0.5 font-sans text-[11px] text-[var(--status-danger)]">
                            {w.failure_reason}
                          </div>
                        )}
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
          </>
        )}
      </Card>

      {/* Immutable Double-Entry Ledger History */}
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Transaction Ledger ({ledgerHistory.length})</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Immutable accruals, T+7 hold releases, withdrawal locks, and Razorpay settlements.
            </p>
          </div>
          <div className="flex max-w-full flex-nowrap gap-1 overflow-x-auto rounded-xl bg-[var(--bg-subtle)] p-1 text-xs">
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
                  "shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-1 font-medium transition-colors",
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

        {filteredLedger.length === 0 ? (
          <div className="flex flex-col items-start justify-between gap-3 py-2 sm:flex-row sm:items-center">
            <p className="text-sm text-[var(--text-secondary)]">
              {ledgerHistory.length === 0
                ? "No ledger entries yet. Accruals appear automatically as views are verified."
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
        ) : (
          <>
            <div className="divide-y divide-[var(--border-hairline)] md:hidden">
              {filteredLedger.map((entry) => (
                <div key={entry.id} className="space-y-1 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[var(--text-primary)]">
                      {entry.description}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 font-semibold tabular-nums",
                        entry.direction === "credit"
                          ? "text-[var(--status-positive)]"
                          : "text-[var(--text-secondary)]"
                      )}
                    >
                      {entry.direction === "credit" ? "+" : "-"}
                      {formatMoney(entry.amount_minor, "INR")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                    <span className="capitalize">{entry.bucket.replace("_", " ")}</span>
                    <span>{new Date(entry.created_at).toLocaleDateString("en-IN")}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Event</th>
                    <th className="py-2 pr-4 font-medium">Bucket</th>
                    <th className="py-2 pr-4 font-medium">Date</th>
                    <th className="py-2 text-right font-medium">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {filteredLedger.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-3 pr-4 text-xs">
                        <p className="font-medium text-[var(--text-primary)]">{entry.description}</p>
                        <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                          {entry.tx_type}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone="neutral">{entry.bucket.replace("_", " ")}</Badge>
                      </td>
                      <td className="py-3 pr-4 text-xs text-[var(--text-secondary)]">
                        {new Date(entry.created_at).toLocaleDateString("en-IN")}
                      </td>
                      <td
                        className={cn(
                          "py-3 text-right text-xs font-semibold tabular-nums",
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
          </>
        )}
      </Card>

      <RevenueCardModal
        open={showShareCard}
        onClose={() => setShowShareCard(false)}
        username={username}
        lifetimeMinor={totalBalanceMinor}
        availableMinor={wallet.availableMinor}
      />
    </div>
  );
}

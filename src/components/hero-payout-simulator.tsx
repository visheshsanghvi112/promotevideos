"use client";

import { useState } from "react";
import { Calculator, CheckCircle2, ShieldCheck } from "lucide-react";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { PlatformBadge } from "./platform-badge";
import { Badge, Card } from "./ui/card";

export function HeroPayoutSimulator() {
  const [views, setViews] = useState(50000);
  const [cpmInr, setCpmInr] = useState(180);
  const [platform, setPlatform] = useState<"youtube" | "instagram" | "linkedin">("youtube");

  const cpmMinor = cpmInr * 100;
  const grossMinor = Math.floor((views * cpmMinor) / 1000);
  const poolFeeMinor = Math.round(grossMinor * 0.1);
  const brandEscrowMinor = grossMinor + poolFeeMinor;

  return (
    <Card elevated className="relative overflow-hidden p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Calculator className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold">CPM Payout Calculator</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Interactive formula check</p>
          </div>
        </div>
        <Badge tone="positive">
          <ShieldCheck className="h-3 w-3" />
          Integer Ledger
        </Badge>
      </div>

      {/* Platform Verification Channel Selector */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {(["youtube", "instagram", "linkedin"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPlatform(p)}
            className={`cursor-pointer rounded-full transition-all ${
              platform === p
                ? "ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]"
                : "opacity-70 hover:opacity-100"
            }`}
          >
            <PlatformBadge platform={p} />
          </button>
        ))}
      </div>

      {/* Interactive Rate & Views Output */}
      <div className="mt-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Creator Payout (0% fee on creator)
            </span>
            <p className="mt-0.5 text-3xl font-semibold tracking-tight tabular-nums text-[var(--status-positive)]">
              {formatMoney(grossMinor, "INR")}
            </p>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-[var(--text-secondary)]">Brand Escrow (+10%)</span>
            <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
              {formatMoney(brandEscrowMinor, "INR")}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs tabular-nums">
              <span className="font-medium text-[var(--text-primary)]">
                Verified Views: {formatCompactNumber(views)}
              </span>
              <span className="text-[var(--text-secondary)]">5K – 500K</span>
            </div>
            <input
              type="range"
              min={5000}
              max={500000}
              step={5000}
              value={views}
              onChange={(e) => setViews(Number(e.target.value))}
              aria-label="Verified views count"
              className="w-full cursor-pointer accent-[var(--accent)]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs tabular-nums">
              <span className="font-medium text-[var(--text-primary)]">
                Campaign Rate: ₹{cpmInr} / 1K views
              </span>
              <span className="text-[var(--text-secondary)]">₹50 – ₹500</span>
            </div>
            <input
              type="range"
              min={50}
              max={500}
              step={10}
              value={cpmInr}
              onChange={(e) => setCpmInr(Number(e.target.value))}
              aria-label="CPM rate in INR"
              className="w-full cursor-pointer accent-[var(--accent)]"
            />
          </div>
        </div>
      </div>

      {/* Deterministic Formula Footer */}
      <div className="mt-4 space-y-2 text-[11px] text-[var(--text-secondary)]">
        <div className="flex items-center justify-between rounded-xl bg-[var(--bg-subtle)] px-3 py-2 font-mono text-[10.5px]">
          <span>floor(views × rate_paise / 1,000)</span>
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
            = {formatMoney(grossMinor, "INR")}
          </span>
        </div>
        <div className="flex items-center justify-between pt-0.5">
          <span>
            {platform === "youtube"
              ? "Auto-synced via YouTube Data API v3"
              : "Verified via Insights Proof Upload"}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-[var(--status-positive)]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            UPI / IMPS / USDC
          </span>
        </div>
      </div>
    </Card>
  );
}

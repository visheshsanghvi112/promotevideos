"use client";

import { useState } from "react";
import { Calculator, CheckCircle2, ShieldCheck } from "lucide-react";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { PlatformBadge } from "./platform-badge";
import { Badge, Card } from "./ui/card";

const VIEW_PRESETS = [25000, 100000, 250000, 500000] as const;

export function HeroPayoutSimulator() {
  const [views, setViews] = useState(50000);
  const [cpmInr, setCpmInr] = useState(180);
  const [platform, setPlatform] = useState<"youtube" | "instagram" | "linkedin">("youtube");

  const cpmMinor = cpmInr * 100;
  const grossMinor = Math.floor((views * cpmMinor) / 1000);
  const poolFeeMinor = Math.round(grossMinor * 0.1);
  const brandEscrowMinor = grossMinor + poolFeeMinor;

  const viewsPct = Math.round(((views - 5000) / (500000 - 5000)) * 100);
  const cpmPct = Math.round(((cpmInr - 50) / (500 - 50)) * 100);

  return (
    <Card elevated className="relative overflow-hidden p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
            <Calculator className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold">CPM Payout Calculator</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Real-time ledger formula</p>
          </div>
        </div>
        <Badge tone="positive">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          Integer Ledger
        </Badge>
      </div>

      {/* Platform Verification Channel Selector */}
      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Distribution platform">
        {(["youtube", "instagram", "linkedin"] as const).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={platform === p}
            onClick={() => setPlatform(p)}
            className={`cursor-pointer rounded-full transition-[box-shadow,opacity] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              platform === p
                ? "ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]"
                : "opacity-75 hover:opacity-100"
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
            <span className="whitespace-nowrap text-[11px] font-medium text-[var(--text-secondary)]">
              Creator Payout (0% fee)
            </span>
            <p className="font-display mt-0.5 text-3xl font-bold tracking-tight tabular-nums text-[var(--status-positive)]">
              {formatMoney(grossMinor, "INR")}
            </p>
          </div>
          <div className="text-right">
            <span className="whitespace-nowrap text-[11px] text-[var(--text-secondary)]">Escrow (+10%)</span>
            <p className="font-display text-sm font-semibold tabular-nums text-[var(--text-primary)]">
              {formatMoney(brandEscrowMinor, "INR")}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
              <label htmlFor="calc-views" className="font-medium text-[var(--text-primary)]">
                Verified Views: {formatCompactNumber(views)}
              </label>
              <div className="flex items-center gap-1">
                {VIEW_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setViews(preset)}
                    className={`cursor-pointer rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      views === preset
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {formatCompactNumber(preset)}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="calc-views"
              name="calc-views"
              type="range"
              min={5000}
              max={500000}
              step={5000}
              value={views}
              onChange={(e) => setViews(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, var(--accent) ${viewsPct}%, var(--bg-subtle) ${viewsPct}%)`,
              }}
              className="velo-slider w-full"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
              <label htmlFor="calc-cpm" className="font-medium text-[var(--text-primary)]">
                Campaign Rate: ₹{cpmInr} / 1K views
              </label>
              <span className="text-[var(--text-secondary)]">₹50 – ₹500</span>
            </div>
            <input
              id="calc-cpm"
              name="calc-cpm"
              type="range"
              min={50}
              max={500}
              step={10}
              value={cpmInr}
              onChange={(e) => setCpmInr(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, var(--accent) ${cpmPct}%, var(--bg-subtle) ${cpmPct}%)`,
              }}
              className="velo-slider w-full"
            />
          </div>
        </div>
      </div>

      {/* Deterministic Formula Footer */}
      <div className="mt-4 space-y-2 text-[11px] text-[var(--text-secondary)]">
        <div className="flex items-center justify-between rounded-xl bg-[var(--bg-subtle)] px-3 py-2 font-mono text-[10.5px]">
          <span translate="no">floor(views × rate_paise / 1,000)</span>
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
            = {formatMoney(grossMinor, "INR")}
          </span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <span className="whitespace-nowrap">
            {platform === "youtube"
              ? "YouTube Data API v3 sync"
              : "Insights Proof upload"}
          </span>
          <span className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-[var(--status-positive)]">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Razorpay Payouts
          </span>
        </div>
      </div>
    </Card>
  );
}

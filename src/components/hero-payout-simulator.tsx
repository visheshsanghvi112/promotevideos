"use client";

import { useState } from "react";
import { CheckCircle2, Lock, ShieldCheck, TrendingUp } from "lucide-react";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { PlatformBadge } from "./platform-badge";
import { Badge, Card } from "./ui/card";

export function HeroPayoutSimulator() {
  const [views, setViews] = useState(85000);
  const [platform, setPlatform] = useState<"youtube" | "instagram" | "linkedin">("youtube");

  const cpmByPlatform = {
    youtube: 18000, // ₹180
    instagram: 15000, // ₹150
    linkedin: 45000, // ₹450
  }[platform];

  const grossMinor = Math.min(2500000, Math.floor((views * cpmByPlatform) / 1000));
  const escrowTotalMinor = 25000000;
  const remainingPct = Math.max(12, Math.round(((escrowTotalMinor - grossMinor * 3) / escrowTotalMinor) * 100));

  return (
    <Card className="relative overflow-hidden p-6">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--accent)]/12 text-xs font-bold text-[var(--accent)]">
            F
          </div>
          <div>
            <p className="text-xs font-semibold">FinFlow AI — Launch Shorts</p>
            <p className="text-[11px] text-[var(--text-secondary)]">Live Escrow Simulator</p>
          </div>
        </div>
        <Badge tone="positive">
          <ShieldCheck className="h-3 w-3" />
          Escrow Verified
        </Badge>
      </div>

      {/* Platform Switcher */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {(["youtube", "instagram", "linkedin"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPlatform(p)}
            className={`rounded-full transition-all cursor-pointer ${
              platform === p
                ? "ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--bg-surface)]"
                : "opacity-70 hover:opacity-100"
            }`}
          >
            <PlatformBadge platform={p} />
          </button>
        ))}
      </div>

      {/* Computed Payout Metric */}
      <div className="mt-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              Estimated Creator Payout
            </span>
            <p className="mt-0.5 text-3xl font-semibold tracking-tight tabular-nums text-[var(--status-positive)]">
              {formatMoney(grossMinor, "INR")}
            </p>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-[var(--text-secondary)]">Rate / 1K</span>
            <p className="text-sm font-semibold tabular-nums">
              {formatMoney(cpmByPlatform, "INR")}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
            <span className="font-medium text-[var(--text-primary)]">
              {formatCompactNumber(views)} verified views
            </span>
            <span className="text-[var(--text-secondary)]">Cap ₹25,000 / clip</span>
          </div>
          <input
            type="range"
            min={5000}
            max={200000}
            step={5000}
            value={views}
            onChange={(e) => setViews(Number(e.target.value))}
            aria-label="Simulated view count"
            className="w-full accent-[var(--accent)] cursor-pointer"
          />
        </div>
      </div>

      {/* Escrow & Ledger Settlement Preview */}
      <div className="mt-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[var(--text-secondary)]">Remaining Campaign Escrow</span>
          <span className="font-semibold tabular-nums">{remainingPct}% available</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
            style={{ width: `${100 - remainingPct}%` }}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-[var(--text-secondary)]">
          <div className="flex items-center gap-1.5">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>
              {platform === "youtube" ? "Auto-synced Data API" : "Insights Proof Verified"}
            </span>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <Lock className="h-3 w-3 text-[var(--status-positive)]" />
            <span>
              <CheckCircle2 className="mr-0.5 inline h-3 w-3 text-[var(--status-positive)]" />
              UPI / IMPS / USDC
            </span>
          </div>
        </div>
      </div>
    </Card>
  );
}

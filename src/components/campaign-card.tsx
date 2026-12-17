import Link from "next/link";
import { ArrowUpRight, Eye, ShieldCheck, Users } from "lucide-react";
import type { CampaignDTO } from "@/lib/demo-data";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { Badge, Card } from "./ui/card";

export function CampaignCard({ campaign }: { campaign: CampaignDTO }) {
  const spentPct =
    campaign.fundedPoolMinor > 0
      ? Math.min(100, Math.round((campaign.accruedMinor / campaign.fundedPoolMinor) * 100))
      : 0;
  const remainingPct = 100 - spentPct;

  return (
    <Link href={`/campaigns/${campaign.slug}`} className="group block">
      <Card className="flex h-full flex-col justify-between overflow-hidden p-5 transition-colors hover:border-[var(--accent)]/40">
        <div>
          {campaign.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={campaign.coverUrl}
              alt={campaign.title}
              className="mb-4 h-36 w-full rounded-xl object-cover border border-[var(--border-hairline)]"
            />
          )}
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {campaign.niches.slice(0, 2).map((niche) => (
                <Badge key={niche} tone="neutral">
                  {niche}
                </Badge>
              ))}
            </div>
            <Badge
              tone={
                campaign.status === "active"
                  ? "positive"
                  : campaign.status === "budget_exhausted"
                  ? "warning"
                  : "neutral"
              }
            >
              {campaign.status === "active" ? "Active" : campaign.status.replace("_", " ")}
            </Badge>
          </div>

          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {campaign.brandName}
          </p>
          <h3 className="mt-1 flex items-start justify-between gap-2 text-base font-semibold leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)]">
            <span>{campaign.title}</span>
            <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 opacity-40 transition-opacity group-hover:opacity-100" />
          </h3>
          <p className="mt-2 line-clamp-2 text-sm text-[var(--text-secondary)]">
            {campaign.description}
          </p>
        </div>

        <div className="mt-5 space-y-3 border-t border-[var(--border-hairline)] pt-4">
          {/* Transparent Payout & Cap Metrics */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-xs text-[var(--text-secondary)]">
                {campaign.rewardModel === "fixed" ? "Fixed / post" : "Rate / 1k views"}
              </span>
              <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                {campaign.rewardModel === "fixed"
                  ? formatMoney(campaign.fixedRewardMinor, campaign.currency)
                  : formatMoney(campaign.cpmMinor, campaign.currency)}
                {campaign.rewardModel === "hybrid" &&
                  ` + ${formatMoney(campaign.fixedRewardMinor, campaign.currency)}`}
              </p>
            </div>
            <div>
              <span className="text-xs text-[var(--text-secondary)]">Remaining pool</span>
              <p className="text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                {formatMoney(campaign.remainingPoolMinor, campaign.currency)}
              </p>
            </div>
          </div>

          {/* Budget Utilization Bar */}
          <div>
            <div className="mb-1 flex items-center justify-between text-xs text-[var(--text-secondary)] tabular-nums">
              <span>{remainingPct}% available</span>
              <span>Pool {formatMoney(campaign.fundedPoolMinor, campaign.currency)}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent)]"
                style={{ width: `${spentPct}%` }}
              />
            </div>
          </div>

          {/* Pre-Join Eligibility Transparency (Fixes Promote.fun blind joining) */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" />
              Min {formatCompactNumber(campaign.minViews)} views
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {formatCompactNumber(campaign.minFollowers)}+ followers
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-positive)]" />
              Cap {formatMoney(campaign.maxPerCreatorMinor, campaign.currency, { compact: true })}
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}

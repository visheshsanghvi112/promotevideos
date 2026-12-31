import Link from "next/link";
import { ViewTransition } from "react";
import { ArrowUpRight, Eye, ShieldCheck, Users } from "lucide-react";
import type { CampaignDTO } from "@/lib/types";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { PlatformBadge } from "./platform-badge";
import { Badge, Card } from "./ui/card";

export function CampaignCard({
  campaign,
  hasBookmarkButton = false,
}: {
  campaign: CampaignDTO;
  hasBookmarkButton?: boolean;
}) {
  const spentPct =
    campaign.fundedPoolMinor > 0
      ? Math.min(100, Math.round((campaign.accruedMinor / campaign.fundedPoolMinor) * 100))
      : 0;
  const remainingPct = 100 - spentPct;

  return (
    <Link
      href={`/campaigns/${campaign.slug}`}
      transitionTypes={["nav-forward"]}
      className="group block h-full"
    >
      <Card interactive className="flex h-full flex-col justify-between overflow-hidden p-5">
        <div>
          {campaign.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={campaign.coverUrl}
              alt={campaign.title}
              className="mb-4 h-36 w-full rounded-xl object-cover border border-[var(--border-hairline)]"
            />
          ) : (
            <div
              className={`mb-4 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3.5 py-3 ${
                hasBookmarkButton ? "pr-12" : ""
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)]/12 text-xs font-bold text-[var(--accent)]">
                  {campaign.brandName[0]?.toUpperCase() ?? "V"}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {campaign.brandName}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {campaign.submissionsCount} clip(s) submitted
                  </p>
                </div>
              </div>
              <Badge
                className="shrink-0"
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
          )}

          {campaign.coverUrl && (
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {campaign.brandName}
              </p>
              <Badge
                className={hasBookmarkButton ? "mr-8" : ""}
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
          )}

          <h3 className="flex items-start justify-between gap-2 text-base font-semibold tracking-tight leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)]">
            <ViewTransition name={`campaign-title-${campaign.id}`} share="text-morph">
              <span>{campaign.title}</span>
            </ViewTransition>
            <ArrowUpRight aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 opacity-40 transition-[transform,opacity] duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
          </h3>

          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            {campaign.description}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {campaign.platforms.map((p) => (
              <PlatformBadge key={p} platform={p} compact />
            ))}
            {campaign.niches.slice(0, 2).map((niche) => (
              <Badge key={niche} tone="neutral">
                {niche}
              </Badge>
            ))}
          </div>
        </div>

        <div className="mt-5 space-y-3 border-t border-[var(--border-hairline)] pt-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-[11px] text-[var(--text-secondary)]">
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
              <span className="text-[11px] text-[var(--text-secondary)]">Remaining pool</span>
              <p className="text-sm font-semibold tabular-nums text-[var(--status-positive)]">
                {formatMoney(campaign.remainingPoolMinor, campaign.currency)}
              </p>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
              <span>{remainingPct}% available</span>
              <span>Pool {formatMoney(campaign.fundedPoolMinor, campaign.currency)}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${spentPct}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" />
              Min {formatCompactNumber(campaign.minViews)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {formatCompactNumber(campaign.minFollowers)}+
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

"use client";

import { startTransition, useMemo, useState, ViewTransition } from "react";
import { toast } from "sonner";
import { Bookmark, Search } from "lucide-react";
import type { CampaignDTO } from "@/lib/types";
import { CampaignCard } from "./campaign-card";
import { Card } from "./ui/card";
import { cn } from "./ui/button";

export function CampaignsExplorer({
  initialCampaigns,
  initialBookmarkedIds = [],
  connectedAccounts = [],
  isLoggedIn = false,
}: {
  initialCampaigns: CampaignDTO[];
  initialBookmarkedIds?: string[];
  connectedAccounts?: { platform: string; followers_count: number }[];
  isLoggedIn?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<string>("all");
  const [niche, setNiche] = useState<string>("all");
  const [rewardModel, setRewardModel] = useState<"all" | "cpm" | "fixed" | "hybrid">("all");
  const [segment, setSegment] = useState<"all" | "saved" | "eligible" | "almost_gone">("all");
  const [sortBy, setSortBy] = useState<"newest" | "cpm" | "remaining" | "pool">("newest");
  const [bookmarked, setBookmarked] = useState<Set<string>>(() => new Set(initialBookmarkedIds));

  const allNiches = useMemo(() => {
    const set = new Set<string>();
    initialCampaigns.forEach((c) => c.niches.forEach((n) => set.add(n)));
    return Array.from(set).sort();
  }, [initialCampaigns]);

  async function toggleBookmark(campaignId: string) {
    if (!isLoggedIn) {
      toast.info("Sign in to bookmark campaigns.");
      return;
    }
    const next = new Set(bookmarked);
    const wasSaved = next.has(campaignId);
    if (wasSaved) next.delete(campaignId);
    else next.add(campaignId);
    setBookmarked(next);

    try {
      const res = await fetch(`/api/campaigns/${campaignId}/bookmark`, { method: "POST" });
      if (!res.ok) throw new Error();
      toast.success(wasSaved ? "Removed from saved" : "Saved to bookmarks");
    } catch {
      setBookmarked(new Set(bookmarked));
      toast.error("Could not update bookmark");
    }
  }

  const filtered = useMemo(() => {
    return initialCampaigns
      .filter((c) => {
        const q = query.trim().toLowerCase();
        const matchesQuery =
          !q ||
          c.title.toLowerCase().includes(q) ||
          c.brandName.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q);
        const matchesPlatform =
          platform === "all" || c.platforms.includes(platform as CampaignDTO["platforms"][number]);
        const matchesNiche = niche === "all" || c.niches.includes(niche);
        const matchesReward = rewardModel === "all" || c.rewardModel === rewardModel;

        if (!matchesQuery || !matchesPlatform || !matchesNiche || !matchesReward) {
          return false;
        }

        if (segment === "saved") {
          return bookmarked.has(c.id);
        }
        if (segment === "almost_gone") {
          const pctRemaining =
            c.fundedPoolMinor > 0 ? c.remainingPoolMinor / c.fundedPoolMinor : 0;
          return c.status === "active" && pctRemaining > 0 && pctRemaining <= 0.3;
        }
        if (segment === "eligible") {
          if (connectedAccounts.length === 0) return false;
          return connectedAccounts.some(
            (acc) =>
              c.platforms.includes(acc.platform as CampaignDTO["platforms"][number]) &&
              acc.followers_count >= c.minFollowers
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "cpm") return b.cpmMinor - a.cpmMinor;
        if (sortBy === "remaining") return b.remainingPoolMinor - a.remainingPoolMinor;
        if (sortBy === "pool") return b.fundedPoolMinor - a.fundedPoolMinor;
        return new Date(b.startAt).getTime() - new Date(a.startAt).getTime();
      });
  }, [initialCampaigns, query, platform, niche, rewardModel, segment, sortBy, bookmarked, connectedAccounts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Campaign Marketplace</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Every campaign displays its remaining pool, minimum view floor, follower requirement, and creator cap upfront.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[var(--bg-subtle)] p-1 text-xs">
          {(
            [
              { id: "all", label: "All Campaigns" },
              { id: "eligible", label: "Eligible for Me" },
              { id: "saved", label: `Saved (${bookmarked.size})` },
              { id: "almost_gone", label: "Ending Soon" },
            ] as const
          ).map((seg) => (
            <button
              key={seg.id}
              type="button"
              onClick={() => startTransition(() => setSegment(seg.id))}
              className={cn(
                "relative rounded-lg px-3 py-1.5 font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                segment === seg.id
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              <span>{seg.label}</span>
              {segment === seg.id && (
                <ViewTransition name="marketplace-segment-pill" share="tab-pill">
                  <span
                    className="pointer-events-none absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-[var(--accent)]"
                    aria-hidden="true"
                  />
                </ViewTransition>
              )}
            </button>
          ))}
        </div>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <input
              id="campaign-search"
              name="q"
              aria-label="Search campaigns"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search campaigns, brands, or topics…"
              className="h-10 w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm focus:border-[var(--accent)]"
            />
          </div>

          <select
            id="campaign-platform"
            name="platform"
            aria-label="Filter by platform"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="h-10 w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none md:col-span-2"
          >
            <option value="all">All Platforms</option>
            <option value="youtube">YouTube Shorts</option>
            <option value="instagram">Instagram Reels</option>
            <option value="tiktok">TikTok</option>
            <option value="linkedin">LinkedIn B2B</option>
          </select>

          <select
            id="campaign-reward"
            name="rewardModel"
            aria-label="Filter by payout model"
            value={rewardModel}
            onChange={(e) => setRewardModel(e.target.value as typeof rewardModel)}
            className="h-10 w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none md:col-span-2"
          >
            <option value="all">All Models</option>
            <option value="cpm">CPM Only</option>
            <option value="fixed">Fixed Bounty</option>
            <option value="hybrid">Hybrid</option>
          </select>

          <select
            id="campaign-niche"
            name="niche"
            aria-label="Filter by niche"
            value={niche}
            onChange={(e) => setNiche(e.target.value)}
            className="h-10 w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none md:col-span-2"
          >
            <option value="all">All Niches</option>
            {allNiches.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          <select
            id="campaign-sort"
            name="sortBy"
            aria-label="Sort campaigns"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-10 w-full min-w-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none md:col-span-2"
          >
            <option value="newest">Newest</option>
            <option value="cpm">Highest CPM</option>
            <option value="remaining">Most Remaining</option>
            <option value="pool">Highest Budget</option>
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium">No campaigns match these filters.</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {segment === "eligible" && connectedAccounts.length === 0
              ? "Connect a social account in Settings to automatically match eligible campaigns."
              : "Clear your search query or switch filters to see all active pools."}
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => {
            const isSaved = bookmarked.has(c.id);
            return (
              <div key={c.id} className="relative">
                <CampaignCard campaign={c} hasBookmarkButton />
                <button
                  type="button"
                  onClick={() => toggleBookmark(c.id)}
                  aria-label={isSaved ? "Remove bookmark" : "Bookmark campaign"}
                  className={cn(
                    "absolute right-6 top-6 z-10 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm transition-colors cursor-pointer",
                    isSaved
                      ? "text-[var(--accent)] border-[var(--accent)]/40"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  )}
                >
                  <Bookmark className={cn("h-4 w-4", isSaved && "fill-current")} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

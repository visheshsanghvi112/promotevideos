"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { CampaignDTO } from "@/lib/demo-data";
import { CampaignCard } from "./campaign-card";
import { Card } from "./ui/card";

export function CampaignsExplorer({
  initialCampaigns,
}: {
  initialCampaigns: CampaignDTO[];
}) {
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<string>("all");
  const [niche, setNiche] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"newest" | "cpm" | "remaining" | "pool">("newest");

  const allNiches = useMemo(() => {
    const set = new Set<string>();
    initialCampaigns.forEach((c) => c.niches.forEach((n) => set.add(n)));
    return Array.from(set).sort();
  }, [initialCampaigns]);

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
        return matchesQuery && matchesPlatform && matchesNiche;
      })
      .sort((a, b) => {
        if (sortBy === "cpm") return b.cpmMinor - a.cpmMinor;
        if (sortBy === "remaining") return b.remainingPoolMinor - a.remainingPoolMinor;
        if (sortBy === "pool") return b.fundedPoolMinor - a.fundedPoolMinor;
        return new Date(b.startAt).getTime() - new Date(a.startAt).getTime();
      });
  }, [initialCampaigns, query, platform, niche, sortBy]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Campaign Marketplace</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Every campaign displays its remaining pool, minimum view floor, follower requirement, and creator cap upfront.
        </p>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--text-secondary)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search campaigns, brands, or topics..."
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>

          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="h-10 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none"
          >
            <option value="all">All Platforms</option>
            <option value="youtube">YouTube Shorts</option>
            <option value="instagram">Instagram Reels</option>
            <option value="tiktok">TikTok</option>
            <option value="linkedin">LinkedIn B2B</option>
          </select>

          <div className="flex gap-2">
            <select
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              className="h-10 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none"
            >
              <option value="all">All Niches</option>
              {allNiches.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-10 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm outline-none"
            >
              <option value="newest">Newest</option>
              <option value="cpm">Highest CPM</option>
              <option value="remaining">Most Remaining</option>
              <option value="pool">Highest Budget</option>
            </select>
          </div>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-sm font-medium">No campaigns match these filters.</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Clear your search query or switch platform filters to see all active pools.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <CampaignCard key={c.id} campaign={c} />
          ))}
        </div>
      )}
    </div>
  );
}

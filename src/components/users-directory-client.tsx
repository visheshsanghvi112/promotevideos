"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import type { PublicCreatorRow } from "@/app/users/page";
import { formatCompactNumber } from "@/lib/format";
import { Badge, Card } from "./ui/card";

export function UsersDirectoryClient({ creators }: { creators: PublicCreatorRow[] }) {
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<"followers" | "views" | "pages">("followers");

  const totals = useMemo(() => {
    return creators.reduce(
      (acc, c) => {
        acc.pages += c.pagesCount;
        acc.followers += c.totalFollowers;
        return acc;
      },
      { pages: 0, followers: 0 }
    );
  }, [creators]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return creators
      .filter(
        (c) =>
          !q ||
          c.username.toLowerCase().includes(q) ||
          c.displayName.toLowerCase().includes(q) ||
          c.bio.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (sortBy === "views") return b.totalViews - a.totalViews;
        if (sortBy === "pages") return b.pagesCount - a.pagesCount;
        return b.totalFollowers - a.totalFollowers;
      });
  }, [creators, query, sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Creator Directory</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Verified public creators and multi-page operators (private profiles hidden).
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs tabular-nums">
          <Badge tone="neutral">{creators.length} Creators</Badge>
          <Badge tone="neutral">{formatCompactNumber(totals.pages)} Pages</Badge>
          <Badge tone="accent">{formatCompactNumber(totals.followers)} Followers</Badge>
        </div>
      </div>

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--text-secondary)]" />
            <input
              id="creator-search"
              name="creator-search"
              aria-label="Search creators by handle or niche"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search creators by handle or niche..."
              className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
          <select
            id="creator-sort"
            name="creator-sort"
            aria-label="Sort creators"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-10 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
          >
            <option value="followers">Most Followers</option>
            <option value="views">Most Views</option>
            <option value="pages">Most Pages</option>
          </select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-[var(--text-secondary)]">
          {creators.length === 0
            ? "No public creators registered yet."
            : `No public creators found matching "${query}".`}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <Link key={c.id} href={`/u/${c.username}`} className="group block">
              <Card interactive className="flex h-full flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {c.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={c.avatarUrl}
                          alt={c.username}
                          className="h-11 w-11 rounded-full object-cover border border-[var(--border-hairline)]"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)]/12 text-sm font-semibold text-[var(--accent)]">
                          {c.username[0]?.toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-semibold group-hover:text-[var(--accent)]">
                          {c.displayName}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">@{c.username}</p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-[var(--text-secondary)] opacity-50 group-hover:opacity-100" />
                  </div>
                  <p className="mt-3 line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {c.bio || "Short-form & B2B creator on Velo."}
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--border-hairline)] pt-3 text-xs tabular-nums">
                  <div>
                    <span className="text-[var(--text-secondary)]">Followers</span>
                    <p className="font-semibold">{formatCompactNumber(c.totalFollowers)}</p>
                  </div>
                  <div>
                    <span className="text-[var(--text-secondary)]">Views</span>
                    <p className="font-semibold">{formatCompactNumber(c.totalViews)}</p>
                  </div>
                  <div>
                    <span className="text-[var(--text-secondary)]">Pages</span>
                    <p className="font-semibold">{c.pagesCount}</p>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

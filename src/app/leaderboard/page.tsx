import { Crown, Trophy } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getViewerSession } from "@/lib/data-service";
import { formatCompactNumber, formatMoney, maskUsername } from "@/lib/format";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LeaderboardPage() {
  const session = await getViewerSession();

  let leaders: { username: string; views: number; earnedMinor: number; posts: number }[] = [];

  if (session.mode === "live") {
    const admin = createAdminSupabase();
    if (admin) {
      const { data: subs } = await admin
        .from("content_submissions")
        .select("user_id, current_views, accrued_minor, profiles(username, is_private_profile)")
        .in("status", ["approved", "tracking", "completed"]);

      const agg = new Map<string, { username: string; views: number; earnedMinor: number; posts: number }>();
      for (const s of subs ?? []) {
        const prof = Array.isArray(s.profiles) ? s.profiles[0] : s.profiles;
        const display = maskUsername(prof?.username ?? "creator", Boolean(prof?.is_private_profile));
        const cur = agg.get(s.user_id) ?? { username: display, views: 0, earnedMinor: 0, posts: 0 };
        cur.views += Number(s.current_views ?? 0);
        cur.earnedMinor += Number(s.accrued_minor ?? 0);
        cur.posts += 1;
        agg.set(s.user_id, cur);
      }
      leaders = Array.from(agg.values()).sort((a, b) => b.views - a.views);
    }
  }

  const topThree = leaders.slice(0, 3);
  // Display order on desktop podium: #2 left, #1 center elevated, #3 right
  const podiumOrder =
    topThree.length === 3
      ? [
          { row: topThree[1], rank: 2 },
          { row: topThree[0], rank: 1 },
          { row: topThree[2], rank: 3 },
        ]
      : topThree.map((row, idx) => ({ row, rank: idx + 1 }));

  return (
    <AppShell session={session}>
      <div className="space-y-6">
        <PageHeader
          title="Creator Leaderboard"
          subtitle="Top creators ranked by verified cumulative views across active campaigns."
          badge={
            <Badge tone="accent">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Live Rankings
            </Badge>
          }
        />

        {/* Top 3 Podium */}
        {podiumOrder.length > 0 && (
          <div className="grid items-end gap-4 md:grid-cols-3">
            {podiumOrder.map(({ row, rank }) => (
              <Card
                key={`${row.username}-${rank}`}
                interactive
                className={`p-5 ${
                  rank === 1
                    ? "border-[var(--accent)]/40 md:pb-8"
                    : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <Badge tone={rank === 1 ? "accent" : "neutral"}>
                    {rank === 1 && <Crown className="h-3 w-3" />}
                    Rank #{rank}
                  </Badge>
                  <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {row.posts} clip(s)
                  </span>
                </div>
                <div className="mt-4 flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold ${
                      rank === 1
                        ? "bg-[var(--accent)] text-white"
                        : "bg-[var(--bg-subtle)] text-[var(--text-primary)]"
                    }`}
                  >
                    {row.username[0]?.toUpperCase() ?? "C"}
                  </div>
                  <div>
                    <p className="font-semibold tracking-tight">{row.username}</p>
                    <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                      {formatCompactNumber(row.views)} verified views
                    </p>
                  </div>
                </div>
                <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
                  <span className="text-[11px] text-[var(--text-secondary)]">Total Accrued</span>
                  <p className="text-xl font-semibold tracking-tight tabular-nums text-[var(--status-positive)]">
                    {formatMoney(row.earnedMinor, "INR")}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        )}

        <Card className="overflow-hidden">
          {leaders.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--text-secondary)]">
              No tracked submissions yet. Submit and verify clips to populate live rankings.
            </div>
          ) : (
            <>
              <div className="divide-y divide-[var(--border-hairline)] md:hidden">
                {leaders.map((row, i) => (
                  <div key={`${row.username}-${i}`} className="flex items-center justify-between gap-3 p-4 text-xs">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="font-semibold tabular-nums text-[var(--text-secondary)]">#{i + 1}</span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{row.username}</p>
                        <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                          {row.posts} clip(s) · {formatCompactNumber(row.views)} views
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums text-[var(--status-positive)]">
                      {formatMoney(row.earnedMinor, "INR")}
                    </span>
                  </div>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Rank</th>
                      <th className="px-5 py-3 font-medium">Creator</th>
                      <th className="px-5 py-3 text-right font-medium">Clips</th>
                      <th className="px-5 py-3 text-right font-medium">Verified Views</th>
                      <th className="px-5 py-3 text-right font-medium">Total Accrued</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {leaders.map((row, i) => (
                      <tr key={`${row.username}-${i}`} className="transition-colors hover:bg-[var(--bg-canvas)]/60">
                        <td className="px-5 py-3.5 font-semibold tabular-nums">#{i + 1}</td>
                        <td className="px-5 py-3.5 font-medium">{row.username}</td>
                        <td className="px-5 py-3.5 text-right tabular-nums">
                          <Badge tone="neutral">{row.posts}</Badge>
                        </td>
                        <td className="px-5 py-3.5 text-right tabular-nums">
                          {formatCompactNumber(row.views)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[var(--status-positive)]">
                          {formatMoney(row.earnedMinor, "INR")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
      </div>
    </AppShell>
  );
}

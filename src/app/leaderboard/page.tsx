import { Trophy } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Card } from "@/components/ui/card";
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
  } else {
    leaders = [
      { username: "rohan_clips", views: 412000, earnedMinor: 7416000, posts: 14 },
      { username: "a***a", views: 289000, earnedMinor: 5202000, posts: 9 },
      { username: "dev_b2b", views: 148000, earnedMinor: 6660000, posts: 5 },
    ];
  }

  return (
    <AppShell session={session}>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Creator Leaderboard</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Top creators ranked by verified cumulative views across active campaigns.
            </p>
          </div>
          <Trophy className="h-5 w-5 text-[var(--accent)]" />
        </div>

        <Card className="overflow-hidden">
          {leaders.length === 0 ? (
            <div className="p-8 text-center text-sm text-[var(--text-secondary)]">
              No tracked submissions yet. Submit and sync clips to populate live rankings.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs text-[var(--text-secondary)]">
                <tr>
                  <th className="px-5 py-3 font-medium">Rank</th>
                  <th className="px-5 py-3 font-medium">Creator</th>
                  <th className="px-5 py-3 font-medium text-right">Clips</th>
                  <th className="px-5 py-3 font-medium text-right">Verified Views</th>
                  <th className="px-5 py-3 font-medium text-right">Total Accrued</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {leaders.map((row, i) => (
                  <tr key={`${row.username}-${i}`}>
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
          )}
        </Card>
      </div>
    </AppShell>
  );
}

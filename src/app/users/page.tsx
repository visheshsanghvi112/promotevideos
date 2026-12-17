import { AppShell } from "@/components/app-shell";
import { UsersDirectoryClient } from "@/components/users-directory-client";
import { getViewerSession } from "@/lib/data-service";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export interface PublicCreatorRow {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  xpPoints: number;
  pagesCount: number;
  totalFollowers: number;
  totalViews: number;
}

export default async function UsersDirectoryPage() {
  const session = await getViewerSession();

  let creators: PublicCreatorRow[] = [];

  if (session.mode === "live") {
    const admin = createAdminSupabase();
    if (admin) {
      const [{ data: profiles }, { data: socials }, { data: subs }] = await Promise.all([
        admin
          .from("profiles")
          .select("id, username, display_name, avatar_url, bio, xp_points, is_private_profile")
          .eq("is_private_profile", false)
          .order("created_at", { ascending: false })
          .limit(100),
        admin.from("social_accounts").select("user_id, followers_count").eq("status", "verified"),
        admin
          .from("content_submissions")
          .select("user_id, current_views")
          .in("status", ["approved", "tracking", "completed"]),
      ]);

      const socialAgg = new Map<string, { pages: number; followers: number }>();
      for (const s of socials ?? []) {
        const cur = socialAgg.get(s.user_id) ?? { pages: 0, followers: 0 };
        cur.pages += 1;
        cur.followers += Number(s.followers_count ?? 0);
        socialAgg.set(s.user_id, cur);
      }

      const viewAgg = new Map<string, number>();
      for (const sub of subs ?? []) {
        viewAgg.set(sub.user_id, (viewAgg.get(sub.user_id) ?? 0) + Number(sub.current_views ?? 0));
      }

      creators = (profiles ?? [])
        .map((p) => {
          const sa = socialAgg.get(p.id) ?? { pages: 0, followers: 0 };
          return {
            id: p.id,
            username: p.username,
            displayName: p.display_name ?? p.username,
            avatarUrl: p.avatar_url ?? null,
            bio: p.bio ?? "",
            xpPoints: Number(p.xp_points ?? 0),
            pagesCount: sa.pages,
            totalFollowers: sa.followers,
            totalViews: viewAgg.get(p.id) ?? 0,
          };
        })
        .sort((a, b) => b.totalFollowers - a.totalFollowers);
    }
  } else {
    creators = [
      {
        id: "demo-1",
        username: "rohan_clips",
        displayName: "Rohan Verma",
        avatarUrl: null,
        bio: "Fintech & SaaS short-form editor across YouTube Shorts and Instagram Reels.",
        xpPoints: 1450,
        pagesCount: 4,
        totalFollowers: 285000,
        totalViews: 412000,
      },
      {
        id: "demo-2",
        username: "dev_b2b",
        displayName: "Ananya Nair",
        avatarUrl: null,
        bio: "Developer tooling & cloud infrastructure content on LinkedIn and YouTube.",
        xpPoints: 920,
        pagesCount: 2,
        totalFollowers: 64000,
        totalViews: 148000,
      },
    ];
  }

  return (
    <AppShell session={session}>
      <UsersDirectoryClient creators={creators} />
    </AppShell>
  );
}

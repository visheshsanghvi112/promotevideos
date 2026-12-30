import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  return {
    title: `@${username} — Creator Portfolio · Velo`,
    description: `Verified social reach and campaign performance portfolio for @${username} on Velo.`,
  };
}

export default async function PublicCreatorProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const session = await getViewerSession();

  if (session.mode === "preview") {
    return (
      <AppShell session={session}>
        <Card className="p-8 text-center">
          <h1 className="text-lg font-semibold">@{username}</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Connect Supabase to load live creator portfolios.
          </p>
          <Link href="/users" className="mt-4 inline-block text-sm text-[var(--accent)] underline">
            Back to Creator Directory
          </Link>
        </Card>
      </AppShell>
    );
  }

  const admin = createAdminSupabase();
  if (!admin) notFound();

  const { data: profile } = await admin
    .from("profiles")
    .select("*")
    .eq("username", username.toLowerCase())
    .maybeSingle();

  if (!profile) notFound();

  const isOwner = session.user?.id === profile.id;
  if (profile.is_private_profile && !isOwner) {
    return (
      <AppShell session={session}>
        <div className="mx-auto max-w-xl py-12">
          <Card className="p-8 text-center">
            <Lock className="mx-auto h-8 w-8 text-[var(--text-secondary)]" />
            <h1 className="mt-3 text-lg font-semibold">Private Creator Profile</h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              This creator has enabled privacy mode. Their public portfolio and handles are hidden.
            </p>
          </Card>
        </div>
      </AppShell>
    );
  }

  const [{ data: socials }, { data: subs }] = await Promise.all([
    admin
      .from("social_accounts")
      .select("id, platform, handle, followers_count, status")
      .eq("user_id", profile.id)
      .eq("status", "verified"),
    admin
      .from("content_submissions")
      .select("campaign_id, current_views, accrued_minor, campaigns(title, slug, currency)")
      .eq("user_id", profile.id)
      .in("status", ["approved", "tracking", "completed"]),
  ]);

  const totalFollowers = (socials ?? []).reduce((s, a) => s + Number(a.followers_count ?? 0), 0);
  const totalViews = (subs ?? []).reduce((s, x) => s + Number(x.current_views ?? 0), 0);
  const totalEarnedMinor = (subs ?? []).reduce((s, x) => s + Number(x.accrued_minor ?? 0), 0);

  const byCampaign = new Map<
    string,
    { title: string; slug: string; currency: "INR" | "USD"; views: number; earnedMinor: number }
  >();
  for (const s of subs ?? []) {
    const camp = Array.isArray(s.campaigns) ? s.campaigns[0] : s.campaigns;
    const cur = byCampaign.get(s.campaign_id) ?? {
      title: camp?.title ?? "Campaign",
      slug: camp?.slug ?? "",
      currency: (camp?.currency as "INR" | "USD") ?? "INR",
      views: 0,
      earnedMinor: 0,
    };
    cur.views += Number(s.current_views ?? 0);
    cur.earnedMinor += Number(s.accrued_minor ?? 0);
    byCampaign.set(s.campaign_id, cur);
  }

  const level = Math.floor(Number(profile.xp_points ?? 0) / 1200) + 1;
  const levelProgress = Number(profile.xp_points ?? 0) % 1200;

  return (
    <AppShell session={session}>
      <div className="space-y-6">
        <Link
          href="/users"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Creators
        </Link>

        <Card className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              {profile.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.avatar_url}
                  alt={profile.username}
                  className="h-16 w-16 rounded-full object-cover border border-[var(--border-hairline)]"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--accent)]/12 text-xl font-semibold text-[var(--accent)]">
                  {profile.username[0]?.toUpperCase()}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold">{profile.display_name ?? profile.username}</h1>
                  {profile.kyc_status === "verified" && (
                    <Badge tone="positive">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Verified KYC
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-[var(--text-secondary)]">@{profile.username}</p>
                {profile.bio && (
                  <p className="mt-2 max-w-xl text-sm text-[var(--text-secondary)]">{profile.bio}</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-4 py-2.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                Level {level} · Reputation {Number(profile.reputation_score ?? 100).toFixed(0)}/100
              </div>
              <div className="mt-1.5 h-1.5 w-40 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{ width: `${Math.round((levelProgress / 1200) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[var(--border-hairline)] pt-5 sm:grid-cols-4 tabular-nums">
            <div>
              <span className="text-xs text-[var(--text-secondary)]">Connected pages</span>
              <p className="mt-0.5 text-lg font-semibold">{(socials ?? []).length}</p>
            </div>
            <div>
              <span className="text-xs text-[var(--text-secondary)]">Total followers</span>
              <p className="mt-0.5 text-lg font-semibold">{formatCompactNumber(totalFollowers)}</p>
            </div>
            <div>
              <span className="text-xs text-[var(--text-secondary)]">Verified views</span>
              <p className="mt-0.5 text-lg font-semibold">{formatCompactNumber(totalViews)}</p>
            </div>
            <div>
              <span className="text-xs text-[var(--text-secondary)]">Total accrued</span>
              <p className="mt-0.5 text-lg font-semibold text-[var(--status-positive)]">
                {formatMoney(totalEarnedMinor, "INR")}
              </p>
            </div>
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <h2 className="mb-3 text-base font-semibold">Verified Social Pages</h2>
            {(socials ?? []).length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">No connected pages yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] text-sm">
                {(socials ?? []).map((a) => (
                  <div key={a.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-semibold uppercase text-xs text-[var(--text-secondary)]">
                        {a.platform}
                      </span>{" "}
                      <span className="font-medium">{a.handle}</span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="text-xs text-[var(--text-secondary)]">
                        {formatCompactNumber(Number(a.followers_count))} followers
                      </span>
                      <Badge tone="positive">
                        <CheckCircle2 className="h-3 w-3" />
                        Verified
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="mb-3 text-base font-semibold">Campaign Track Record</h2>
            {byCampaign.size === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">No approved campaign clips yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] text-sm">
                {Array.from(byCampaign.values()).map((row, idx) => (
                  <div key={`${row.slug}-${idx}`} className="flex items-center justify-between py-2.5">
                    <Link href={`/campaigns/${row.slug}`} className="font-medium hover:text-[var(--accent)]">
                      {row.title}
                    </Link>
                    <div className="flex items-center gap-3 tabular-nums text-xs">
                      <span className="text-[var(--text-secondary)]">
                        {formatCompactNumber(row.views)} views
                      </span>
                      <span className="font-semibold text-[var(--status-positive)]">
                        {formatMoney(row.earnedMinor, row.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

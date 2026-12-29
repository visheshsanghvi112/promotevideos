import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { PublishDraftInline } from "@/components/publish-draft-inline";
import { SubmissionProofUpdater } from "@/components/submission-proof-updater";
import { SyncViewsButton } from "@/components/sync-views-button";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { RoleRestrictedCard } from "@/components/ui/role-restricted-card";
import { getViewerSession } from "@/lib/data-service";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MyCampaignsPage() {
  const session = await getViewerSession();

  if (session.user && !session.user.onboardingCompleted) {
    redirect("/onboarding");
  }

  if (session.user && session.user.role === "brand") {
    return (
      <AppShell session={session}>
        <RoleRestrictedCard requiredRole="creator" currentRole="brand" />
      </AppShell>
    );
  }

  let participations: {
    id: string;
    status: string;
    accrued_total_minor: number;
    campaigns: { id: string; slug: string; title: string; status: string; cpm_minor: number; currency: "INR" | "USD" } | null;
  }[] = [];

  let submissions: {
    id: string;
    platform: string;
    post_url: string;
    status: string;
    draft_status: string;
    current_views: number;
    reported_views: number;
    proof_screenshot_url: string | null;
    accrued_minor: number;
    rejection_reason: string | null;
    campaigns: { title: string; slug: string; currency: "INR" | "USD" } | null;
  }[] = [];

  if (session.user && session.mode === "live") {
    const supabase = await createServerSupabase();
    if (supabase) {
      const [{ data: parts }, { data: subs }] = await Promise.all([
        supabase
          .from("campaign_participations")
          .select("id, status, accrued_total_minor, campaigns(id, slug, title, status, cpm_minor, currency)")
          .eq("user_id", session.user.id)
          .order("joined_at", { ascending: false }),
        supabase
          .from("content_submissions")
          .select("id, platform, post_url, status, draft_status, current_views, reported_views, proof_screenshot_url, accrued_minor, rejection_reason, campaigns(title, slug, currency)")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false }),
      ]);

      participations = (parts ?? []).map((p) => ({
        ...p,
        accrued_total_minor: Number(p.accrued_total_minor ?? 0),
        campaigns: Array.isArray(p.campaigns) ? p.campaigns[0] : p.campaigns,
      }));
      submissions = (subs ?? []).map((s) => ({
        ...s,
        current_views: Number(s.current_views ?? 0),
        reported_views: Number(s.reported_views ?? 0),
        proof_screenshot_url: s.proof_screenshot_url ?? null,
        accrued_minor: Number(s.accrued_minor ?? 0),
        campaigns: Array.isArray(s.campaigns) ? s.campaigns[0] : s.campaigns,
      }));
    }
  }

  return (
    <AppShell session={session}>
      <div className="space-y-6">
        <PageHeader
          title="My Campaigns &amp; Clips"
          subtitle="Monitor membership approvals, clip review status, and cumulative view accruals."
          actions={session.user ? <SyncViewsButton /> : undefined}
        />

        {!session.user ? (
          <Card className="p-8 text-center">
            <p className="text-sm font-medium">Sign in to view your joined campaigns and submitted clips.</p>
            <Link href="/auth" className="mt-4 inline-block">
              <Button>Sign in</Button>
            </Link>
          </Card>
        ) : (
          <>
            <Card className="p-5 sm:p-6">
              <h2 className="mb-4 text-base font-semibold">Joined Campaigns ({participations.length})</h2>
              {participations.length === 0 ? (
                <div className="text-sm text-[var(--text-secondary)]">
                  No joined campaigns yet.{" "}
                  <Link href="/campaigns" className="font-medium text-[var(--accent)] hover:underline">
                    Browse marketplace
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)]">
                  {participations.map((p) => (
                    <div key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <Link
                          href={`/campaigns/${p.campaigns?.slug ?? ""}`}
                          className="block truncate text-sm font-semibold hover:text-[var(--accent)]"
                        >
                          {p.campaigns?.title ?? "Campaign"}
                        </Link>
                        <p className="text-xs text-[var(--text-secondary)]">
                          CPM {formatMoney(p.campaigns?.cpm_minor ?? 0, p.campaigns?.currency ?? "INR")}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-3 tabular-nums sm:justify-end">
                        <span className="text-sm font-semibold">
                          {formatMoney(p.accrued_total_minor, p.campaigns?.currency ?? "INR")}
                        </span>
                        <Badge tone="positive">{p.status}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5 sm:p-6">
              <h2 className="mb-4 text-base font-semibold">Submitted Clips ({submissions.length})</h2>
              {submissions.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  Join a campaign and paste your post link to begin tracking views.
                </p>
              ) : (
                <>
                  {/* Mobile Stacked Submission Cards */}
                  <div className="divide-y divide-[var(--border-hairline)] md:hidden">
                    {submissions.map((s) => (
                      <div key={s.id} className="space-y-2 py-4 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{s.campaigns?.title ?? "Campaign"}</p>
                            <span className="uppercase text-[11px] text-[var(--text-secondary)]">{s.platform}</span>
                          </div>
                          <Badge
                            tone={
                              s.status === "approved" || s.status === "tracking"
                                ? "positive"
                                : s.status === "denied"
                                ? "danger"
                                : "warning"
                            }
                          >
                            {s.status.replace("_", " ")}
                          </Badge>
                        </div>

                        <div className="flex items-center justify-between text-xs tabular-nums">
                          <span className="text-[var(--text-secondary)]">
                            {formatCompactNumber(s.current_views)} views
                          </span>
                          <span className="font-semibold text-[var(--status-positive)]">
                            {formatMoney(s.accrued_minor, s.campaigns?.currency ?? "INR")}
                          </span>
                        </div>

                        <a
                          href={s.post_url}
                          target="_blank"
                          rel="noreferrer"
                          className="block break-all text-xs text-[var(--accent)] hover:underline"
                        >
                          {s.post_url}
                        </a>

                        {s.rejection_reason && (
                          <p className="text-xs text-[var(--status-danger)]">{s.rejection_reason}</p>
                        )}

                        <PublishDraftInline
                          submissionId={s.id}
                          platform={s.platform}
                          draftStatus={s.draft_status}
                        />

                        <SubmissionProofUpdater
                          submissionId={s.id}
                          platform={s.platform}
                          status={s.status}
                          initialProofUrl={s.proof_screenshot_url}
                          initialReportedViews={s.reported_views}
                          currentVerifiedViews={s.current_views}
                        />
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                        <tr>
                          <th className="py-2 pr-4 font-medium">Campaign</th>
                          <th className="py-2 pr-4 font-medium">Platform</th>
                          <th className="py-2 pr-4 font-medium">Post</th>
                          <th className="py-2 pr-4 text-right font-medium">Views</th>
                          <th className="py-2 pr-4 text-right font-medium">Accrued</th>
                          <th className="py-2 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-hairline)]">
                        {submissions.map((s) => (
                          <tr key={s.id}>
                            <td className="py-3 pr-4 font-medium">{s.campaigns?.title ?? "Campaign"}</td>
                            <td className="py-3 pr-4 text-xs uppercase text-[var(--text-secondary)]">{s.platform}</td>
                            <td className="py-3 pr-4">
                              <a
                                href={s.post_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs text-[var(--accent)] hover:underline"
                              >
                                View post
                              </a>
                              {s.rejection_reason && (
                                <p className="mt-0.5 text-xs text-[var(--status-danger)]">{s.rejection_reason}</p>
                              )}
                              <PublishDraftInline
                                submissionId={s.id}
                                platform={s.platform}
                                draftStatus={s.draft_status}
                              />
                              <SubmissionProofUpdater
                                submissionId={s.id}
                                platform={s.platform}
                                status={s.status}
                                initialProofUrl={s.proof_screenshot_url}
                                initialReportedViews={s.reported_views}
                                currentVerifiedViews={s.current_views}
                              />
                            </td>
                            <td className="py-3 pr-4 text-right tabular-nums">
                              {formatCompactNumber(s.current_views)}
                            </td>
                            <td className="py-3 pr-4 text-right font-semibold tabular-nums">
                              {formatMoney(s.accrued_minor, s.campaigns?.currency ?? "INR")}
                            </td>
                            <td className="py-3 text-right">
                              <Badge
                                tone={
                                  s.status === "approved" || s.status === "tracking"
                                    ? "positive"
                                    : s.status === "denied"
                                    ? "danger"
                                    : "warning"
                                }
                              >
                                {s.status.replace("_", " ")}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}

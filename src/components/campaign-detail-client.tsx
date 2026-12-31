"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useState, ViewTransition } from "react";
import { toast } from "sonner";
import { ArrowLeft, Bookmark, Calculator, CheckCircle2, Copy, Download, Eye, Link2, Lock, ShieldCheck, Trophy, Users } from "lucide-react";
import type { CampaignDTO } from "@/lib/types";
import { computeCumulativeEarningsMinor, formatCompactNumber, formatMoney } from "@/lib/format";
import { FileUploadField } from "./file-upload";
import { PublishDraftInline } from "./publish-draft-inline";
import { SubmissionProofUpdater } from "./submission-proof-updater";
import { Button, cn } from "./ui/button";
import { Badge, Card } from "./ui/card";
import { FieldLabel, Input, Select } from "./ui/form";

export function CampaignDetailClient({
  campaign,
  viewerRole,
  inviteCode = null,
  isLoggedIn,
  isPreviewMode,
  hasJoined,
  initialBookmarked = false,
  initialTrackingLink = null,
  connectedAccounts,
  mySubmissions,
  leaderboard,
}: {
  campaign: CampaignDTO;
  viewerRole: "creator" | "brand" | "admin" | null;
  inviteCode?: string | null;
  isLoggedIn: boolean;
  isPreviewMode: boolean;
  hasJoined: boolean;
  initialBookmarked?: boolean;
  initialTrackingLink?: { code: string; clicks_count: number } | null;
  connectedAccounts: { id: string; platform: string; handle: string; followers_count: number; status: string }[];
  mySubmissions: {
    id: string;
    platform: string;
    post_url: string;
    status: string;
    draft_status?: string;
    current_views: number;
    reported_views: number;
    proof_screenshot_url: string | null;
    accrued_minor: number;
    rejection_reason: string | null;
  }[];
  leaderboard: { username: string; views: number; earnedMinor: number; posts: number }[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"overview" | "rules" | "leaderboard">("overview");
  const [joining, setJoining] = useState(false);

  // Submission form state
  const matchingAccounts = connectedAccounts.filter((a) =>
    campaign.platforms.includes(a.platform as CampaignDTO["platforms"][number])
  );
  const [selectedAccountId, setSelectedAccountId] = useState(matchingAccounts[0]?.id ?? "");
  const [submissionType, setSubmissionType] = useState<"draft" | "live">(
    campaign.requireDraftApproval ? "draft" : "live"
  );
  const [postUrl, setPostUrl] = useState("");
  const [title, setTitle] = useState("");
  const [draftVideoUrl, setDraftVideoUrl] = useState("");
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofName, setProofName] = useState<string | undefined>(undefined);
  const [reportedViews, setReportedViews] = useState("");
  const [disclosure, setDisclosure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [appealingId, setAppealingId] = useState<string | null>(null);
  const [appealReasons, setAppealReasons] = useState<Record<string, string>>({});
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [trackingLink, setTrackingLink] = useState(initialTrackingLink);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [estViews, setEstViews] = useState(Math.max(campaign.minViews * 5, 25000));

  const selectedAccount = matchingAccounts.find((a) => a.id === selectedAccountId);
  const maxMatchingFollowers = matchingAccounts.reduce(
    (max, a) => Math.max(max, Number(a.followers_count ?? 0)),
    0
  );
  const estPayoutMinor = Math.min(
    campaign.remainingPoolMinor,
    computeCumulativeEarningsMinor({
      views: estViews,
      cpmMinor: campaign.cpmMinor,
      minViews: campaign.minViews,
      maxPerSubmissionMinor: campaign.maxPerSubmissionMinor,
      rewardModel: campaign.rewardModel,
      fixedRewardMinor: campaign.fixedRewardMinor,
    })
  );

  async function toggleBookmark() {
    if (!isLoggedIn) {
      router.push("/auth");
      return;
    }
    const prev = bookmarked;
    setBookmarked(!prev);
    try {
      const res = await fetch(`/api/campaigns/${campaign.id}/bookmark`, { method: "POST" });
      if (!res.ok) throw new Error();
      toast.success(!prev ? "Campaign saved to bookmarks" : "Removed bookmark");
    } catch {
      setBookmarked(prev);
      toast.error("Could not update bookmark");
    }
  }

  async function handleGenerateTrackingLink() {
    setGeneratingLink(true);
    try {
      const res = await fetch("/api/tracking-links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId: campaign.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create link");
        return;
      }
      setTrackingLink({ code: data.link.code, clicks_count: Number(data.link.clicks_count ?? 0) });
      toast.success("Creator attribution link ready!");
    } catch {
      toast.error("Failed to create tracking link");
    } finally {
      setGeneratingLink(false);
    }
  }

  const isBrandAccount = viewerRole === "brand";
  const spentPct =
    campaign.fundedPoolMinor > 0
      ? Math.min(100, Math.round((campaign.accruedMinor / campaign.fundedPoolMinor) * 100))
      : 0;

  async function handleJoin() {
    if (!isLoggedIn) {
      router.push("/auth?tab=register");
      return;
    }
    if (isPreviewMode) {
      toast.info("This is a sample showcase campaign — launch a live campaign in Brand Studio or seed live campaigns from Home.");
      return;
    }
    setJoining(true);
    try {
      const res = await fetch(`/api/campaigns/${campaign.id}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(inviteCode ? { inviteCode } : {}),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Unable to join campaign");
        return;
      }
      toast.success("Joined campaign. You can now submit clips.");
      router.refresh();
    } catch {
      toast.error("Failed to join campaign");
    } finally {
      setJoining(false);
    }
  }

  async function handleSubmitClip(e: React.FormEvent) {
    e.preventDefault();
    const account = connectedAccounts.find((a) => a.id === selectedAccountId);
    if (!account) {
      toast.error("Select a verified connected social page first.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: campaign.id,
          socialAccountId: account.id,
          platform: account.platform,
          submissionType: campaign.requireDraftApproval ? submissionType : "live",
          postUrl: submissionType === "draft" && campaign.requireDraftApproval ? "" : postUrl,
          title: title || undefined,
          proofScreenshotUrl: proofUrl ?? undefined,
          reportedViews: reportedViews.trim() ? Math.max(0, Math.floor(Number(reportedViews) || 0)) : undefined,
          draftVideoUrl: draftVideoUrl.trim() || undefined,
          disclosureConfirmed: disclosure,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Submission failed");
        return;
      }
      toast.success("Clip submitted for brand review.");
      setPostUrl("");
      setTitle("");
      setDraftVideoUrl("");
      setProofUrl(null);
      setProofName(undefined);
      setReportedViews("");
      setDisclosure(false);
      router.refresh();
    } catch {
      toast.error("Submission error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAppeal(submissionId: string) {
    const reason = (appealReasons[submissionId] ?? "").trim();
    if (reason.length < 10) {
      toast.error("Provide at least 10 characters explaining why this clip meets the brief.");
      return;
    }
    setAppealingId(submissionId);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/appeal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Appeal failed");
        return;
      }
      toast.success("Appeal submitted to brand reviewers.");
      setAppealReasons((prev) => ({ ...prev, [submissionId]: "" }));
    } catch {
      toast.error("Appeal failed");
    } finally {
      setAppealingId(null);
    }
  }

  return (
    <ViewTransition
      enter={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
      exit={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
      default="none"
    >
      <div className="space-y-6">
        <Link
          href="/campaigns"
          transitionTypes={["nav-back"]}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to marketplace
        </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Main Column */}
        <div className="space-y-6 lg:col-span-2">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="positive" className="capitalize">
                  {campaign.status.replace("_", " ")}
                </Badge>
                {campaign.niches.map((n) => (
                  <Badge key={n} tone="neutral">
                    {n}
                  </Badge>
                ))}
              </div>
              <Button type="button" size="sm" variant="outline" onClick={toggleBookmark}>
                <Bookmark className={cn("h-3.5 w-3.5", bookmarked && "fill-current text-[var(--accent)]")} />
                {bookmarked ? "Saved" : "Save"}
              </Button>
            </div>
            <ViewTransition name={`campaign-title-${campaign.id}`} share="text-morph">
              <h1 className="mt-3 text-2xl font-semibold tracking-tight">{campaign.title}</h1>
            </ViewTransition>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Sponsored by <span className="font-medium text-[var(--text-primary)]">{campaign.brandName}</span>
            </p>
          </div>

          {/* Mobile Quick Rate + Escrow + Join Summary (< lg) */}
          <Card className="space-y-3 p-4 lg:hidden">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="text-[11px] text-[var(--text-secondary)]">Reward Rate</span>
                <p className="text-lg font-semibold tabular-nums">
                  {campaign.rewardModel === "fixed"
                    ? formatMoney(campaign.fixedRewardMinor, campaign.currency)
                    : `${formatMoney(campaign.cpmMinor, campaign.currency)} / 1k`}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-[var(--text-secondary)]">Remaining Escrow</span>
                <p className="text-sm font-semibold tabular-nums text-[var(--status-positive)]">
                  {formatMoney(campaign.remainingPoolMinor, campaign.currency)}
                </p>
              </div>
            </div>
            {!isBrandAccount &&
              (hasJoined ? (
                <div className="flex items-center justify-center gap-2 rounded-xl bg-[var(--status-positive-bg)] py-2 text-xs font-semibold text-[var(--status-positive)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Joined — Submit clip below
                </div>
              ) : (
                <Button size="md" className="w-full" onClick={handleJoin} disabled={joining}>
                  {joining ? "Joining…" : isLoggedIn ? "Join Campaign" : "Sign in to Join"}
                </Button>
              ))}
          </Card>

          {/* Segmented Tabs with ViewTransition sliding indicator */}
          <div className="inline-flex rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
            {(["overview", "rules", "leaderboard"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => startTransition(() => setTab(t))}
                className={cn(
                  "relative rounded-lg px-4 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]",
                  tab === t
                    ? "bg-[var(--accent)] text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                )}
              >
                <span>{t === "rules" ? "Rules & Eligibility" : t}</span>
                {tab === t && (
                  <ViewTransition name="campaign-detail-tab" share="tab-pill">
                    <span
                      className="pointer-events-none absolute inset-x-3 bottom-0.5 h-0.5 rounded-full bg-white/85"
                      aria-hidden="true"
                    />
                  </ViewTransition>
                )}
              </button>
            ))}
          </div>

          {tab === "overview" && (
            <div className="space-y-5">
              <Card className="p-6">
                <h2 className="text-base font-semibold">Campaign Brief</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {campaign.description}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-4">
                  <div>
                    <span className="text-xs text-[var(--text-secondary)]">Submissions</span>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums">{campaign.submissionsCount}</p>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--text-secondary)]">Approved</span>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums text-[var(--status-positive)]">
                      {campaign.approvedCount}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--text-secondary)]">Total views</span>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums">
                      {formatCompactNumber(campaign.totalViews)}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-[var(--text-secondary)]">Payable views</span>
                    <p className="mt-0.5 text-lg font-semibold tabular-nums">
                      {formatCompactNumber(campaign.payableViews)}
                    </p>
                  </div>
                </div>
              </Card>

              {/* Post-Join Submission Form (Creators & Admins only) */}
              {hasJoined && !isBrandAccount && (
                <Card className="p-5 sm:p-6">
                  <h2 className="text-base font-semibold">Submit Content</h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Paste your published post link. Duplicate URLs across the campaign are blocked automatically.
                  </p>

                  {matchingAccounts.length === 0 ? (
                    <div className="mt-4 rounded-xl bg-[var(--status-warning-bg)] p-3 text-xs text-[var(--status-warning)]">
                      Connect a verified {campaign.platforms.join(" or ")} account in{" "}
                      <Link href="/settings" className="font-semibold underline">Settings</Link> before submitting.
                    </div>
                  ) : (
                    <form onSubmit={handleSubmitClip} className="mt-4 space-y-4">
                      <div>
                        <FieldLabel htmlFor="sub-account">Connected Social Page</FieldLabel>
                        <Select
                          id="sub-account"
                          value={selectedAccountId}
                          onChange={(e) => setSelectedAccountId(e.target.value)}
                        >
                          {matchingAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.platform.toUpperCase()} — {acc.handle} ({formatCompactNumber(acc.followers_count)} followers)
                            </option>
                          ))}
                        </Select>
                      </div>

                      {campaign.requireDraftApproval && (
                        <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold">Pre-Publish Draft Approval</span>
                            <div className="inline-flex rounded-lg bg-[var(--bg-subtle)] p-0.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() => setSubmissionType("draft")}
                                className={cn(
                                  "cursor-pointer rounded-md px-2.5 py-1 font-medium",
                                  submissionType === "draft"
                                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                                    : "text-[var(--text-secondary)]"
                                )}
                              >
                                Step 1: Submit Draft
                              </button>
                              <button
                                type="button"
                                onClick={() => setSubmissionType("live")}
                                className={cn(
                                  "cursor-pointer rounded-md px-2.5 py-1 font-medium",
                                  submissionType === "live"
                                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                                    : "text-[var(--text-secondary)]"
                                )}
                              >
                                Already Live URL
                              </button>
                            </div>
                          </div>
                          <div>
                            <FieldLabel htmlFor="sub-draft-url">
                              Unlisted Draft / Review Link (Google Drive, Frame.io, or Unlisted YouTube)
                            </FieldLabel>
                            <Input
                              id="sub-draft-url"
                              type="url"
                              spellCheck={false}
                              required={submissionType === "draft"}
                              value={draftVideoUrl}
                              onChange={(e) => setDraftVideoUrl(e.target.value)}
                              placeholder="https://drive.google.com/file/d/..."
                            />
                          </div>
                        </div>
                      )}

                      {(!campaign.requireDraftApproval || submissionType === "live") && (
                        <div>
                          <FieldLabel htmlFor="sub-post-url">Published Post / Video URL</FieldLabel>
                          <Input
                            id="sub-post-url"
                            type="url"
                            spellCheck={false}
                            required
                            value={postUrl}
                            onChange={(e) => setPostUrl(e.target.value)}
                            placeholder="https://www.youtube.com/shorts/..."
                          />
                        </div>
                      )}

                      <div>
                        <FieldLabel htmlFor="sub-title">Clip Title (optional)</FieldLabel>
                        <Input
                          id="sub-title"
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="Hook #1 — 30s explainer"
                        />
                      </div>

                      {selectedAccount?.platform === "youtube" ? (
                        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                          YouTube views sync automatically via <strong>YouTube Data API v3</strong> after approval.
                        </div>
                      ) : (
                        <div className="space-y-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold">
                              Insights Screenshot Proof ({selectedAccount?.platform?.toUpperCase() ?? "Social"})
                            </span>
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              Upload now or update later as Reel views grow
                            </span>
                          </div>
                          <FileUploadField
                            label="Insights Screenshot (optional at submit)"
                            hint="PNG/JPG/WebP"
                            folder="proofs"
                            accept="image/png,image/jpeg,image/webp"
                            valueUrl={proofUrl}
                            valueName={proofName}
                            onUploaded={(url, name) => {
                              setProofUrl(url);
                              setProofName(name);
                            }}
                          />
                          <div>
                            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                              Current Views Shown in Insights (optional)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={reportedViews}
                              onChange={(e) => setReportedViews(e.target.value)}
                              placeholder="e.g. 12500"
                              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums outline-none focus:border-[var(--accent)]"
                            />
                          </div>
                        </div>
                      )}

                      <label className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                        <input
                          type="checkbox"
                          required
                          checked={disclosure}
                          onChange={(e) => setDisclosure(e.target.checked)}
                          className="mt-0.5 rounded"
                        />
                        <span>
                          I confirm this clip is original to my linked page, follows campaign tags ({campaign.requiredTags.join(", ") || "none"}), and includes required sponsorship disclosure.
                        </span>
                      </label>

                      <Button type="submit" disabled={submitting}>
                        {submitting ? "Submitting..." : "Submit for brand review"}
                      </Button>
                    </form>
                  )}

                  {/* Creator Attribution Tracking Link */}
                  <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold">Attribution Bio / Comment Link</p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          Paste this short UTM link in your bio or pinned comment so brands see verified click attribution.
                        </p>
                      </div>
                      {trackingLink ? (
                        <div className="flex items-center gap-2">
                          <code className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs">
                            /r/{trackingLink.code}
                          </code>
                          <Badge tone="positive">{trackingLink.clicks_count} clicks</Badge>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              navigator.clipboard.writeText(`${window.location.origin}/r/${trackingLink.code}`);
                              toast.success("Tracking link copied");
                            }}
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={generatingLink}
                          onClick={handleGenerateTrackingLink}
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          {generatingLink ? "Creating..." : "Generate Short Link"}
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              )}

              {mySubmissions.length > 0 && (
                <Card className="p-6">
                  <h2 className="mb-3 text-base font-semibold">Your Submissions</h2>
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {mySubmissions.map((s) => (
                      <div key={s.id} className="space-y-2 py-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <a
                              href={s.post_url}
                              target="_blank"
                              rel="noreferrer"
                              className="block break-all font-medium text-[var(--accent)] hover:underline"
                            >
                              {s.post_url}
                            </a>
                        {s.rejection_reason && (
                          <p className="mt-0.5 text-xs text-[var(--status-danger)]">
                            Reason: {s.rejection_reason}
                          </p>
                        )}
                          </div>
                          <div className="flex items-center gap-3 tabular-nums">
                            <span className="text-xs text-[var(--text-secondary)]">
                              {formatCompactNumber(s.current_views)} verified views
                            </span>
                            <span className="font-semibold">
                              {formatMoney(s.accrued_minor, campaign.currency)}
                            </span>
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
                        </div>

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

                        {s.status === "denied" && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              value={appealReasons[s.id] ?? ""}
                              onChange={(e) =>
                                setAppealReasons((prev) => ({ ...prev, [s.id]: e.target.value }))
                              }
                              placeholder="Explain why this rejection should be overturned..."
                              className="h-8 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs"
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={appealingId === s.id}
                              onClick={() => handleAppeal(s.id)}
                            >
                              {appealingId === s.id ? "Sending..." : "Appeal denial"}
                            </Button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          )}

          {tab === "rules" && (
            <Card className="space-y-5 p-6">
              <div>
                <h2 className="text-base font-semibold">Pre-Join Eligibility &amp; Caps (Transparent)</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Unlike opaque marketplaces, every rule, cap, and minimum view floor is visible before you join.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-[var(--bg-canvas)] p-3 text-xs">
                    <span className="text-[var(--text-secondary)]">Accepted Platforms</span>
                    <p className="mt-1 font-semibold capitalize">{campaign.platforms.join(", ")}</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-canvas)] p-3 text-xs">
                    <span className="text-[var(--text-secondary)]">Minimum Followers</span>
                    <p className="mt-1 font-semibold tabular-nums">{campaign.minFollowers.toLocaleString()} followers</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-canvas)] p-3 text-xs">
                    <span className="text-[var(--text-secondary)]">Minimum Eligible Views</span>
                    <p className="mt-1 font-semibold tabular-nums">{campaign.minViews.toLocaleString()} views / clip</p>
                  </div>
                  <div className="rounded-xl bg-[var(--bg-canvas)] p-3 text-xs">
                    <span className="text-[var(--text-secondary)]">Max Payout Caps</span>
                    <p className="mt-1 font-semibold tabular-nums">
                      {formatMoney(campaign.maxPerSubmissionMinor, campaign.currency)} / clip ·{" "}
                      {formatMoney(campaign.maxPerCreatorMinor, campaign.currency)} / creator
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <h3 className="text-sm font-semibold">Content Guidelines</h3>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--text-secondary)]">
                  {campaign.rulesMarkdown}
                </pre>
                {campaign.requiredTags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {campaign.requiredTags.map((tag) => (
                      <Badge key={tag} tone="accent">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {hasJoined ? (
                (campaign.assetLinks?.length ?? 0) > 0 && (
                  <div className="border-t border-[var(--border-hairline)] pt-4">
                    <h3 className="text-sm font-semibold">Unlocked Brand Asset Packs</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {campaign.assetLinks?.map((a) => (
                        <a key={a.url} href={a.url} target="_blank" rel="noreferrer">
                          <Button size="sm" variant="outline">
                            <Download className="h-3.5 w-3.5" />
                            {a.name}
                          </Button>
                        </a>
                      ))}
                    </div>
                  </div>
                )
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs text-[var(--text-secondary)]">
                  <Lock className="h-4 w-4 text-[var(--accent)]" />
                  Join the campaign to unlock direct brand media packs and submit content.
                </div>
              )}
            </Card>
          )}

          {tab === "leaderboard" && (
            <Card className="p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">Campaign Leaderboard</h2>
                <Trophy className="h-4 w-4 text-[var(--accent)]" />
              </div>
              {leaderboard.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No approved submissions tracked on this campaign yet.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)] text-sm">
                  {leaderboard.map((row, idx) => (
                    <div key={`${row.username}-${idx}`} className="flex items-center justify-between py-3">
                      <div className="flex items-center gap-3">
                        <span className="w-6 text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                          #{idx + 1}
                        </span>
                        <span className="font-medium">{row.username}</span>
                        <Badge tone="neutral">{row.posts} clips</Badge>
                      </div>
                      <div className="flex items-center gap-4 tabular-nums">
                        <span className="text-xs text-[var(--text-secondary)]">
                          {formatCompactNumber(row.views)} views
                        </span>
                        <span className="font-semibold text-[var(--status-positive)]">
                          {formatMoney(row.earnedMinor, campaign.currency)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Right Sticky Summary Rail */}
        <div className="space-y-4">
          <Card className="sticky top-20 space-y-5 p-6">
            <div>
              <span className="text-xs text-[var(--text-secondary)]">Reward Rate</span>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {campaign.rewardModel === "fixed"
                  ? formatMoney(campaign.fixedRewardMinor, campaign.currency)
                  : `${formatMoney(campaign.cpmMinor, campaign.currency)} / 1k views`}
              </p>
              {campaign.rewardModel === "hybrid" && (
                <p className="text-xs font-medium text-[var(--status-positive)]">
                  + {formatMoney(campaign.fixedRewardMinor, campaign.currency)} fixed per approved post
                </p>
              )}
            </div>

            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Remaining escrow</span>
                <span className="font-semibold tabular-nums">
                  {formatMoney(campaign.remainingPoolMinor, campaign.currency)}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${spentPct}%` }} />
              </div>
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                <span>{formatMoney(campaign.accruedMinor, campaign.currency)} accrued</span>
                <span>{formatMoney(campaign.fundedPoolMinor, campaign.currency)} pool</span>
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5" /> Minimum views
                </span>
                <span className="font-medium text-[var(--text-primary)] tabular-nums">
                  {campaign.minViews.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5" /> Min followers
                </span>
                <span className="font-medium text-[var(--text-primary)] tabular-nums">
                  {campaign.minFollowers.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5" /> Creator cap
                </span>
                <span className="font-medium text-[var(--text-primary)] tabular-nums">
                  {formatMoney(campaign.maxPerCreatorMinor, campaign.currency)}
                </span>
              </div>
            </div>

            {isBrandAccount ? (
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2.5 text-center text-xs text-[var(--text-secondary)]">
                Brand accounts browse campaigns in read-only mode.
              </div>
            ) : hasJoined ? (
              <div className="flex items-center justify-center gap-2 rounded-xl bg-[var(--status-positive-bg)] py-2.5 text-xs font-semibold text-[var(--status-positive)]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Joined — Submit clip on Overview
              </div>
            ) : (
              <Button size="lg" className="w-full" onClick={handleJoin} disabled={joining}>
                {joining ? "Joining…" : isLoggedIn ? "Join Campaign" : "Sign in to Join"}
              </Button>
            )}

            {/* Live Pre-Join Eligibility Check */}
            {isLoggedIn && !isBrandAccount && (
              <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-4 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">Eligibility Check</span>
                <div className="flex items-center justify-between text-[var(--text-secondary)]">
                  <span>Matching social page</span>
                  <span className={matchingAccounts.length > 0 ? "text-[var(--status-positive)] font-medium" : "text-[var(--status-warning)]"}>
                    {matchingAccounts.length > 0 ? "Connected" : `Needs ${campaign.platforms[0]}`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[var(--text-secondary)]">
                  <span>Follower requirement</span>
                  <span className={maxMatchingFollowers >= campaign.minFollowers ? "text-[var(--status-positive)] font-medium" : "text-[var(--status-warning)]"}>
                    {maxMatchingFollowers >= campaign.minFollowers ? "Met" : `${maxMatchingFollowers}/${campaign.minFollowers}`}
                  </span>
                </div>
              </div>
            )}

            {/* Interactive Earnings Estimator */}
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Calculator className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Earnings Estimator
                </span>
                <span className="font-semibold tabular-nums text-[var(--status-positive)]">
                  {formatMoney(estPayoutMinor, campaign.currency)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={250000}
                step={1000}
                value={estViews}
                onChange={(e) => setEstViews(Number(e.target.value))}
                className="w-full accent-[var(--accent)]"
              />
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                <span>At {formatCompactNumber(estViews)} views</span>
                <span>
                  {estViews < campaign.minViews
                    ? `Below ${formatCompactNumber(campaign.minViews)} floor`
                    : "Capped at per-clip limit"}
                </span>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
    </ViewTransition>
  );
}

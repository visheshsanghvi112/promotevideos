"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Check, Download, ExternalLink, FileText, Pause, Play, RefreshCw, RotateCcw, ShieldCheck, TrendingUp, UserPlus, X } from "lucide-react";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { openRazorpayCheckout } from "@/lib/razorpay-checkout";
import { PerformanceChart } from "./performance-chart";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";

export function BrandModerationClient({
  campaign,
  hasPaidInvoice,
  razorpayReady,
  attributionClicks = 0,
  chartSeries = [],
  submissions,
  openAppeals,
}: {
  campaign: {
    id: string;
    title: string;
    status: string;
    fundedPoolMinor: number;
    remainingPoolMinor: number;
    accruedMinor: number;
  };
  hasPaidInvoice: boolean;
  razorpayReady: boolean;
  attributionClicks?: number;
  chartSeries?: { day: string; views: number; earningsInr: number }[];
  submissions: {
    id: string;
    platform: string;
    postUrl: string;
    title: string;
    status: string;
    currentViews: number;
    reportedViews: number;
    proofScreenshotUrl: string | null;
    draftVideoUrl?: string | null;
    verificationMethod: string;
    accruedMinor: number;
    rejectionReason: string | null;
    creatorUsername: string;
    socialHandle: string;
  }[];
  openAppeals: {
    id: string;
    submissionId: string;
    reason: string;
    creatorUsername: string;
    postUrl: string;
  }[];
}) {
  const router = useRouter();
  const [denyReasons, setDenyReasons] = useState<Record<string, string>>({});
  const [verifiedViewInputs, setVerifiedViewInputs] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fundingPoolInr, setFundingPoolInr] = useState("5000");
  const [inviteTarget, setInviteTarget] = useState("");
  const [inviteRole, setInviteRole] = useState<"reviewer" | "manager" | "finance">("reviewer");

  const totalViews = submissions.reduce((sum, s) => sum + s.currentViews, 0);
  const approvedCount = submissions.filter((s) =>
    ["approved", "tracking", "completed"].includes(s.status)
  ).length;
  const approvalRate =
    submissions.length > 0 ? Math.round((approvedCount / submissions.length) * 100) : 0;
  const effectiveCpmMinor =
    totalViews > 0 ? Math.round((campaign.accruedMinor * 1000) / totalViews) : 0;

  const pendingSubs = submissions.filter((s) => s.status === "pending_review");

  function toggleSelected(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function bulkApproveSelected() {
    if (selectedIds.length === 0) return;
    setBusyId("bulk_approve");
    try {
      const res = await fetch("/api/submissions/bulk-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: campaign.id,
          submissionIds: selectedIds,
          decision: "approved",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Bulk approve failed");
        return;
      }
      toast.success(`Approved ${data.updated} submission(s).`);
      setSelectedIds([]);
      router.refresh();
    } catch {
      toast.error("Bulk approve failed");
    } finally {
      setBusyId(null);
    }
  }

  function exportCsv() {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "Submission ID",
      "Creator",
      "Platform",
      "Handle",
      "Post URL",
      "Status",
      "Verified Views",
      "Reported Views",
      "Accrued INR",
    ];
    const lines = [
      headers.map(esc).join(","),
      ...submissions.map((s) =>
        [
          s.id,
          s.creatorUsername,
          s.platform,
          s.socialHandle,
          s.postUrl,
          s.status,
          s.currentViews,
          s.reportedViews,
          (s.accruedMinor / 100).toFixed(2),
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${campaign.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Campaign CSV exported");
  }

  async function moderate(submissionId: string, decision: "approved" | "denied") {
    const reason = denyReasons[submissionId] ?? "";
    if (decision === "denied" && !reason.trim()) {
      toast.error("Enter a rejection reason before denying.");
      return;
    }
    setBusyId(submissionId);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, rejectionReason: reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Moderation failed");
        return;
      }
      toast.success(`Submission ${decision}`);
      router.refresh();
    } catch {
      toast.error("Moderation failed");
    } finally {
      setBusyId(null);
    }
  }

  async function runBrandAction(payload: Record<string, unknown>, busyKey: string, okMsg: string) {
    setBusyId(busyKey);
    try {
      const res = await fetch(`/api/brand/campaigns/${campaign.id}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Action failed");
        return;
      }
      toast.success(okMsg);
      setInviteTarget("");
      router.refresh();
    } catch {
      toast.error("Action failed");
    } finally {
      setBusyId(null);
    }
  }

  async function triggerSync(submissionId: string, simulateViews?: number) {
    setBusyId(submissionId);
    try {
      const res = await fetch("/api/cron/sync-views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId, ...(simulateViews !== undefined ? { simulateViews } : {}) }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Sync failed");
        return;
      }
      toast.success("View snapshot captured and CPM ledger updated.");
      router.refresh();
    } catch {
      toast.error("Sync failed");
    } finally {
      setBusyId(null);
    }
  }

  async function verifyViews(submissionId: string, defaultViews: number) {
    const raw = verifiedViewInputs[submissionId];
    const verifiedViews = Math.max(0, Math.floor(Number(raw ?? defaultViews) || 0));
    setBusyId(`verify_${submissionId}`);
    try {
      const res = await fetch(`/api/submissions/${submissionId}/verify-views`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verifiedViews, approveIfPending: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Verification failed");
        return;
      }
      toast.success(`Verified ${verifiedViews.toLocaleString("en-US")} views and updated ledger.`);
      router.refresh();
    } catch {
      toast.error("Verification failed");
    } finally {
      setBusyId(null);
    }
  }

  async function fundWithRazorpay() {
    if (!razorpayReady) {
      toast.error("Configure Razorpay Test keys in .env.local first.");
      return;
    }
    const orderRes = await fetch("/api/payments/razorpay/order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaignId: campaign.id, poolInr: Number(fundingPoolInr) }),
    });
    const orderData = await orderRes.json();
    if (!orderRes.ok) {
      toast.error(orderData.error ?? "Order creation failed");
      return;
    }
    await openRazorpayCheckout({
      keyId: orderData.keyId,
      orderId: orderData.orderId,
      amountMinor: orderData.breakdown.totalMinor,
      currency: orderData.currency ?? "INR",
      name: "Velo Escrow (Test Mode)",
      description: `Top up ${campaign.title}`,
      onVerified: () => {
        toast.success("Escrow funded!");
        router.refresh();
      },
      onError: (msg) => {
        toast.error(msg);
      },
      onDismiss: () => {
        toast.info("Payment cancelled.");
      },
    });
  }

  return (
    <div className="space-y-6">
      <Link
        href="/brand"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Brand Studio
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{campaign.title}</h1>
            <Badge tone={campaign.status === "active" ? "positive" : "warning"}>
              {campaign.status.replace("_", " ")}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)] tabular-nums">
            Remaining Escrow: {formatMoney(campaign.remainingPoolMinor, "INR")} · Accrued:{" "}
            {formatMoney(campaign.accruedMinor, "INR")} · Funded:{" "}
            {formatMoney(campaign.fundedPoolMinor, "INR")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasPaidInvoice && (
            <Link href={`/brand/campaigns/${campaign.id}/invoice`}>
              <Button size="sm" variant="outline">
                <FileText className="h-3.5 w-3.5" />
                GST Invoice
              </Button>
            </Link>
          )}
          <Button size="sm" variant="outline" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          {campaign.status === "active" && (
            <Button
              size="sm"
              variant="outline"
              disabled={busyId === "pause"}
              onClick={() => runBrandAction({ action: "pause" }, "pause", "Campaign paused")}
            >
              <Pause className="h-3.5 w-3.5" />
              Pause
            </Button>
          )}
          {campaign.status === "paused" && (
            <Button
              size="sm"
              variant="outline"
              disabled={busyId === "resume"}
              onClick={() => runBrandAction({ action: "resume" }, "resume", "Campaign resumed")}
            >
              <Play className="h-3.5 w-3.5" />
              Resume
            </Button>
          )}
          {["active", "paused"].includes(campaign.status) && (
            <Button
              size="sm"
              variant="outline"
              disabled={busyId === "refund"}
              onClick={() =>
                runBrandAction(
                  { action: "refund_and_end" },
                  "refund",
                  "Campaign completed and unspent pool returned to brand credit."
                )
              }
            >
              <RotateCcw className="h-3.5 w-3.5" />
              End &amp; Refund Unspent
            </Button>
          )}
          <input
            type="number"
            min={500}
            value={fundingPoolInr}
            onChange={(e) => setFundingPoolInr(e.target.value)}
            className="h-8 w-24 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs tabular-nums"
          />
          <Button size="sm" onClick={fundWithRazorpay}>
            {campaign.status === "pending_funding" ? "Fund & Activate" : "Top Up Escrow"}
          </Button>
        </div>
      </div>

      {/* Brand ROI Analytics Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 tabular-nums">
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Total Verified Views</span>
          <p className="mt-1 text-xl font-semibold">{formatCompactNumber(totalViews)}</p>
        </Card>
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Effective CPM</span>
          <p className="mt-1 text-xl font-semibold">{formatMoney(effectiveCpmMinor, "INR")}</p>
        </Card>
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Approval Rate</span>
          <p className="mt-1 text-xl font-semibold">{approvalRate}%</p>
        </Card>
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Total Spend</span>
          <p className="mt-1 text-xl font-semibold">{formatMoney(campaign.accruedMinor, "INR")}</p>
        </Card>
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Attribution Clicks</span>
          <p className="mt-1 text-xl font-semibold">{formatCompactNumber(attributionClicks)}</p>
        </Card>
      </div>

      {chartSeries.length > 0 && (
        <Card className="p-6">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">7-Day Campaign Reach Velocity</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Aggregated verified view snapshots across submitted clips
              </p>
            </div>
            <Badge tone="accent">
              <TrendingUp className="h-3.5 w-3.5" />
              ROI Telemetry
            </Badge>
          </div>
          <PerformanceChart data={chartSeries} />
        </Card>
      )}

      {/* Open Appeals Queue */}
      {openAppeals.length > 0 && (
        <Card className="p-6">
          <h2 className="mb-3 text-base font-semibold">Open Creator Appeals ({openAppeals.length})</h2>
          <div className="divide-y divide-[var(--border-hairline)]">
            {openAppeals.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <span className="font-semibold">@{a.creatorUsername}</span>{" "}
                  <a href={a.postUrl} target="_blank" rel="noreferrer" className="text-xs text-[var(--accent)] hover:underline">
                    View clip
                  </a>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">&ldquo;{a.reason}&rdquo;</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busyId === a.id}
                    onClick={() =>
                      runBrandAction(
                        { action: "review_appeal", appealId: a.id, decision: "approved_overturned" },
                        a.id,
                        "Appeal approved — clip moved to Approved."
                      )
                    }
                  >
                    Overturn &amp; Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyId === a.id}
                    onClick={() =>
                      runBrandAction(
                        { action: "review_appeal", appealId: a.id, decision: "upheld" },
                        a.id,
                        "Denial upheld."
                      )
                    }
                  >
                    Uphold Denial
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Submission Moderation Inbox */}
      <Card className="p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Submission Moderation Inbox ({submissions.length})</h2>
          {pendingSubs.length > 0 && (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === pendingSubs.length ? [] : pendingSubs.map((s) => s.id)
                  )
                }
              >
                {selectedIds.length === pendingSubs.length ? "Clear selection" : `Select all pending (${pendingSubs.length})`}
              </Button>
              {selectedIds.length > 0 && (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={busyId === "bulk_approve"}
                  onClick={bulkApproveSelected}
                >
                  <Check className="h-3.5 w-3.5" />
                  Approve Selected ({selectedIds.length})
                </Button>
              )}
            </div>
          )}
        </div>
        {submissions.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No creator clips submitted yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {submissions.map((s) => (
              <div key={s.id} className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {s.status === "pending_review" && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s.id)}
                        onChange={() => toggleSelected(s.id)}
                        aria-label={`Select ${s.title}`}
                        className="h-4 w-4 rounded"
                      />
                    )}
                    <span className="font-semibold text-sm">{s.creatorUsername}</span>
                    <Badge tone="neutral">{s.platform.toUpperCase()} · {s.socialHandle}</Badge>
                    <Badge
                      tone={
                        s.status === "approved" || s.status === "tracking"
                          ? "positive"
                          : s.status === "denied" || s.status === "clawed_back"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {s.status.replace("_", " ")}
                    </Badge>
                  </div>
                  <a
                    href={s.postUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block text-xs text-[var(--accent)] hover:underline"
                  >
                    {s.postUrl}
                  </a>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                    {formatCompactNumber(s.currentViews)} verified views · {formatMoney(s.accruedMinor, "INR")} accrued
                    {s.reportedViews > 0 && (
                      <span className="ml-2 text-[var(--text-primary)]">
                        · {formatCompactNumber(s.reportedViews)} creator-reported
                      </span>
                    )}
                  </p>
                  {s.proofScreenshotUrl && (
                    <a
                      href={s.proofScreenshotUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mr-3 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open Insights Screenshot Proof
                    </a>
                  )}
                  {s.draftVideoUrl && (
                    <a
                      href={s.draftVideoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--status-positive)] hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Pre-Publish Draft Link
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {s.status === "pending_review" && (
                    <>
                      <input
                        placeholder="Rejection reason (if denying)"
                        value={denyReasons[s.id] ?? ""}
                        onChange={(e) =>
                          setDenyReasons((prev) => ({ ...prev, [s.id]: e.target.value }))
                        }
                        className="h-8 w-48 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busyId === s.id}
                        onClick={() => moderate(s.id, "approved")}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={busyId === s.id}
                        onClick={() => moderate(s.id, "denied")}
                      >
                        <X className="h-3.5 w-3.5" />
                        Deny
                      </Button>
                    </>
                  )}
                  {["pending_review", "approved", "tracking"].includes(s.status) && s.platform !== "youtube" && (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        value={verifiedViewInputs[s.id] ?? String(s.reportedViews || s.currentViews)}
                        onChange={(e) =>
                          setVerifiedViewInputs((prev) => ({ ...prev, [s.id]: e.target.value }))
                        }
                        aria-label="Verified views count"
                        className="h-8 w-28 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs tabular-nums"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === `verify_${s.id}`}
                        onClick={() => verifyViews(s.id, s.reportedViews || s.currentViews)}
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {s.status === "pending_review" ? "Approve & Verify Views" : "Verify Views"}
                      </Button>
                    </div>
                  )}
                  {(s.status === "approved" || s.status === "tracking") && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === s.id}
                      onClick={() =>
                        s.platform === "youtube" ? triggerSync(s.id) : triggerSync(s.id, 2500)
                      }
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {s.platform === "youtube" ? "Sync YouTube API" : "Simulate +2.5k"}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Invite Brand Team Member */}
      <Card className="p-6">
        <h2 className="mb-1 text-base font-semibold">Team Access</h2>
        <p className="mb-4 text-xs text-[var(--text-secondary)]">
          Invite another registered Velo user by username or email to review clips or manage billing.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            value={inviteTarget}
            onChange={(e) => setInviteTarget(e.target.value)}
            placeholder="teammate@company.com or username"
            className="h-9 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
          />
          <select
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
            className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 text-sm"
          >
            <option value="reviewer">Reviewer</option>
            <option value="manager">Manager</option>
            <option value="finance">Finance</option>
          </select>
          <Button
            size="sm"
            disabled={!inviteTarget.trim() || busyId === "invite"}
            onClick={() =>
              runBrandAction(
                { action: "invite_member", usernameOrEmail: inviteTarget, memberRole: inviteRole },
                "invite",
                "Team member added to brand workspace."
              )
            }
          >
            <UserPlus className="h-3.5 w-3.5" />
            Invite member
          </Button>
        </div>
      </Card>
    </div>
  );
}

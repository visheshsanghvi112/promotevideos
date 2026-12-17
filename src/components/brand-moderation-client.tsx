"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Check, FileText, Pause, Play, RefreshCw, RotateCcw, UserPlus, X } from "lucide-react";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";

export function BrandModerationClient({
  campaign,
  hasPaidInvoice,
  razorpayReady,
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
  submissions: {
    id: string;
    platform: string;
    postUrl: string;
    title: string;
    status: string;
    currentViews: number;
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

  async function triggerSync(submissionId: string) {
    setBusyId(submissionId);
    try {
      const res = await fetch("/api/cron/sync-views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId }),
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
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => {
      const RazorpayCtor = window.Razorpay;
      if (!RazorpayCtor) return;
      const rzp = new RazorpayCtor({
        key: orderData.keyId,
        amount: orderData.breakdown.totalMinor,
        currency: "INR",
        name: "Velo Escrow (Test Mode)",
        description: `Top up ${campaign.title}`,
        order_id: orderData.orderId,
        handler: async (response: Record<string, string>) => {
          const verifyRes = await fetch("/api/payments/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          if (verifyRes.ok) {
            toast.success("Escrow funded!");
            router.refresh();
          } else {
            toast.error("Signature verification failed");
          }
        },
      });
      rzp.open();
    };
    document.body.appendChild(script);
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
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
      </div>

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
        <h2 className="mb-4 text-base font-semibold">Submission Moderation Inbox ({submissions.length})</h2>
        {submissions.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No creator clips submitted yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {submissions.map((s) => (
              <div key={s.id} className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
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
                    {formatCompactNumber(s.currentViews)} views · {formatMoney(s.accruedMinor, "INR")} accrued
                  </p>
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
                  {(s.status === "approved" || s.status === "tracking") && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === s.id}
                      onClick={() => triggerSync(s.id)}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Sync Views (+2.5k test)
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

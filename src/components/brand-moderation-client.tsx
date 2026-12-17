"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Check, RefreshCw, X } from "lucide-react";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";

export function BrandModerationClient({
  campaign,
  razorpayReady,
  submissions,
}: {
  campaign: {
    id: string;
    title: string;
    status: string;
    fundedPoolMinor: number;
    remainingPoolMinor: number;
    accruedMinor: number;
  };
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
}) {
  const router = useRouter();
  const [denyReasons, setDenyReasons] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [fundingPoolInr, setFundingPoolInr] = useState("5000");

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

        <div className="flex items-center gap-2">
          <input
            type="number"
            min={500}
            value={fundingPoolInr}
            onChange={(e) => setFundingPoolInr(e.target.value)}
            className="h-9 w-28 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm tabular-nums"
          />
          <Button size="sm" onClick={fundWithRazorpay}>
            {campaign.status === "pending_funding" ? "Fund & Activate (Test)" : "Top Up Escrow (Test)"}
          </Button>
        </div>
      </div>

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
                          : s.status === "denied"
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
    </div>
  );
}

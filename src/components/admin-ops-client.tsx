"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { formatCompactNumber, formatMoney } from "@/lib/format";
import { Button } from "./ui/button";
import { Badge, Card } from "./ui/card";
import { Input } from "./ui/form";
import { PageHeader } from "./ui/page-header";

export function AdminOpsClient({
  isAdminRole,
  reconciliation,
  withdrawals,
  pendingBalances,
  proofQueue,
  fraudFlags,
  verificationRequests = [],
  supportTickets = [],
  authEvents = [],
  systemErrorLogs = [],
  auditLogs,
}: {
  isAdminRole: boolean;
  reconciliation: {
    totalDebitsMinor: number;
    totalCreditsMinor: number;
    balanced: boolean;
    entryCount: number;
  };
  withdrawals: {
    id: string;
    amount_minor: number;
    rail: string;
    destination_masked: string;
    status: string;
    provider_ref?: string | null;
    username: string;
  }[];
  pendingBalances: {
    userId: string;
    username: string;
    balanceMinor: number;
  }[];
  proofQueue: {
    id: string;
    platform: string;
    postUrl: string;
    status: string;
    currentViews: number;
    reportedViews: number;
    proofScreenshotUrl: string | null;
    username: string;
    campaignTitle: string;
  }[];
  fraudFlags: {
    id: string;
    entity_type: string;
    entity_id: string;
    risk_score: number;
    reason_codes: string[];
    status: string;
    created_at: string;
  }[];
  verificationRequests?: {
    id: string;
    subject_type: string;
    legal_name: string;
    tax_id_masked: string;
    document_url: string;
    status: string;
    username: string;
  }[];
  supportTickets?: {
    id: string;
    category: string;
    subject: string;
    message: string;
    status: string;
    admin_response: string | null;
    username: string;
    created_at: string;
  }[];
  authEvents?: {
    id: string;
    event_type: string;
    email_masked: string | null;
    provider: string | null;
    ip_address: string | null;
    country_code: string | null;
    error_message: string | null;
    created_at: string;
  }[];
  systemErrorLogs?: {
    id: string;
    severity: string;
    source: string;
    route: string | null;
    message: string;
    digest: string | null;
    created_at: string;
  }[];
  auditLogs: {
    id: string;
    action: string;
    entity_type: string;
    entity_id: string | null;
    created_at: string;
  }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [verifiedInputs, setVerifiedInputs] = useState<Record<string, string>>({});
  const [utrInputs, setUtrInputs] = useState<Record<string, string>>({});
  const [ticketReplies, setTicketReplies] = useState<Record<string, string>>({});
  const [authFilter, setAuthFilter] = useState<"all" | "failed" | "oauth" | "security">("all");

  const filteredAuthEvents = authEvents.filter((ev) => {
    if (authFilter === "all") return true;
    if (authFilter === "failed") return ev.event_type.includes("failed") || ev.event_type === "role_denied";
    if (authFilter === "oauth") return ev.provider === "google" || ev.event_type.includes("oauth");
    return ev.event_type === "role_denied" || ev.event_type === "password_updated";
  });

  async function verifySubmissionViews(submissionId: string, fallbackViews: number) {
    const raw = verifiedInputs[submissionId];
    const verifiedViews = Math.max(0, Math.floor(Number(raw ?? fallbackViews) || 0));
    setBusy(`verify_${submissionId}`);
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
      setBusy(null);
    }
  }

  async function runAction(payload: Record<string, unknown>, key: string, msg: string) {
    setBusy(key);
    try {
      const res = await fetch("/api/admin/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Action failed");
        return;
      }
      toast.success(msg);
      router.refresh();
    } catch {
      toast.error("Action failed");
    } finally {
      setBusy(null);
    }
  }

  async function syncAll() {
    setBusy("sync_all");
    try {
      const res = await fetch("/api/cron/sync-views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Synced ${data.synced} submission(s).`);
      router.refresh();
    } catch {
      toast.error("Sync failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Operations &amp; Ledger"
        subtitle="Double-entry invariant monitoring, hold releases, fraud clawbacks, and Razorpay payout settlements."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={!isAdminRole || busy === "scan_fraud"}
              onClick={() => runAction({ action: "scan_fraud" }, "scan_fraud", "Anomaly scan complete.")}
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Run Anomaly Scan
            </Button>
            <Button variant="outline" size="sm" onClick={syncAll} disabled={busy === "sync_all"}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Run Global View Sync
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!isAdminRole || busy === "run_deletions"}
              onClick={() =>
                runAction(
                  { action: "run_deletions" },
                  "run_deletions",
                  "Executed due 7-day soft-deletion anonymization sweep."
                )
              }
            >
              Run Due Deletions (7d+)
            </Button>
          </>
        }
      />

      {!isAdminRole && (
        <Card className="border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)] p-4 text-xs text-[var(--status-warning)]">
          Sign in with an authorized administrator email listed in <code className="font-mono">ADMIN_EMAILS</code> to execute hold releases, fraud clawbacks, and withdrawal settlements.
        </Card>
      )}

      {/* Double-Entry Reconciliation Banner */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-[var(--status-positive)]" />
            <div>
              <h2 className="text-base font-semibold">Double-Entry Ledger Reconciliation</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {reconciliation.entryCount} immutable journal entries verified
              </p>
            </div>
          </div>
          <Badge tone={reconciliation.balanced ? "positive" : "danger"}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            {reconciliation.balanced ? "Balanced (Debits == Credits)" : "MISMATCH DETECTED"}
          </Badge>
        </div>

        <div className="mt-4 grid gap-4 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
          <div>
            <span className="text-xs text-[var(--text-secondary)]">Total Ledger Debits</span>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {formatMoney(reconciliation.totalDebitsMinor, "INR")}
            </p>
          </div>
          <div>
            <span className="text-xs text-[var(--text-secondary)]">Total Ledger Credits</span>
            <p className="mt-1 text-xl font-semibold tabular-nums">
              {formatMoney(reconciliation.totalCreditsMinor, "INR")}
            </p>
          </div>
        </div>
      </Card>

      {/* Social Insights Proof Queue (Instagram / TikTok / LinkedIn) */}
      <Card className="p-6">
        <h2 className="mb-1 text-base font-semibold">
          Social Insights Verification Queue ({proofQueue.length})
        </h2>
        <p className="mb-4 text-xs text-[var(--text-secondary)]">
          Inspect Instagram, TikTok, and LinkedIn Insights screenshots and record verified views directly into the ACID ledger.
        </p>
        {proofQueue.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No non-YouTube submissions waiting for view verification.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {proofQueue.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">@{item.username}</span>
                    <Badge tone="neutral">{item.platform.toUpperCase()}</Badge>
                    <span className="text-xs text-[var(--text-secondary)]">{item.campaignTitle}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <a
                      href={item.postUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[var(--accent)] hover:underline"
                    >
                      Open Post
                    </a>
                    {item.proofScreenshotUrl ? (
                      <a
                        href={item.proofScreenshotUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Insights Screenshot ({formatCompactNumber(item.reportedViews)} reported)
                      </a>
                    ) : (
                      <span className="text-[var(--text-secondary)]">
                        No screenshot yet · {formatCompactNumber(item.reportedViews)} reported
                      </span>
                    )}
                    <span className="text-[var(--text-secondary)] tabular-nums">
                      Currently verified: {formatCompactNumber(item.currentViews)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    id={`verified-views-${item.id}`}
                    name={`verified-views-${item.id}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={verifiedInputs[item.id] ?? String(item.reportedViews || item.currentViews)}
                    onChange={(e) =>
                      setVerifiedInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    aria-label="Verified views"
                    className="h-9 w-28 text-xs tabular-nums"
                  />
                  <Button
                    size="sm"
                    disabled={!isAdminRole || busy === `verify_${item.id}`}
                    onClick={() =>
                      verifySubmissionViews(item.id, item.reportedViews || item.currentViews)
                    }
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {item.status === "pending_review" ? "Approve & Verify" : "Verify Views"}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Pending Holds Ready to Release */}
      <Card className="p-6">
        <h2 className="mb-4 text-base font-semibold">Creator Pending Holds ({pendingBalances.length})</h2>
        {pendingBalances.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No pending balances awaiting release.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {pendingBalances.map((p) => (
              <div key={p.userId} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <span className="font-semibold">{p.username}</span>
                  <span className="ml-3 tabular-nums text-[var(--text-secondary)]">
                    {formatMoney(p.balanceMinor, "INR")} in T+7 hold
                  </span>
                </div>
                <Button
                  size="sm"
                  disabled={!isAdminRole || busy === p.userId}
                  onClick={() =>
                    runAction(
                      { action: "release_pending", userId: p.userId, amountMinor: p.balanceMinor },
                      p.userId,
                      "Released pending balance to Available."
                    )
                  }
                >
                  Release Hold → Available
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Withdrawal Queue */}
      <Card className="p-6">
        <h2 className="mb-4 text-base font-semibold">Withdrawal Settlement Queue ({withdrawals.length})</h2>
        {withdrawals.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No withdrawal requests yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {withdrawals.map((w) => (
              <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <span className="font-semibold">{w.username}</span>
                  <span className="ml-2 text-xs uppercase text-[var(--text-secondary)]">
                    {w.rail} · {w.destination_masked}
                  </span>
                  <p className="text-xs font-semibold tabular-nums">
                    {formatMoney(w.amount_minor, "INR")}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    className="capitalize"
                    tone={
                      w.status === "settled"
                        ? "positive"
                        : w.status === "failed"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {w.status.replace("_", " ")}
                  </Badge>
                  {w.status === "pending_approval" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        id={`utr-${w.id}`}
                        name={`utr-${w.id}`}
                        value={utrInputs[w.id] ?? ""}
                        onChange={(e) =>
                          setUtrInputs((prev) => ({ ...prev, [w.id]: e.target.value }))
                        }
                        placeholder="UTR / Payout Ref"
                        aria-label="UTR or Razorpay payout reference"
                        className="h-9 w-40 text-xs"
                      />
                      <Button
                        size="sm"
                        disabled={!isAdminRole || busy === w.id}
                        onClick={() =>
                          runAction(
                            {
                              action: "finalize_withdrawal",
                              withdrawalId: w.id,
                              outcome: "settled",
                              providerRef: utrInputs[w.id]?.trim() || undefined,
                            },
                            w.id,
                            "Withdrawal marked Settled."
                          )
                        }
                      >
                        Mark Settled
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={!isAdminRole || busy === w.id}
                        onClick={() =>
                          runAction(
                            {
                              action: "finalize_withdrawal",
                              withdrawalId: w.id,
                              outcome: "failed",
                              failureReason: "Operator marked payout failed",
                            },
                            w.id,
                            "Payout marked failed — funds reverted to Available."
                          )
                        }
                      >
                        Mark Failed &amp; Revert
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Fraud Review Queue */}
      <Card className="p-6">
        <h2 className="mb-4 text-base font-semibold">Fraud &amp; Anomaly Queue ({fraudFlags.length})</h2>
        {fraudFlags.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No flagged submissions. Run Anomaly Scan to check engagement outliers (&ge;10k views with &lt;0.5% engagement).
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {fraudFlags.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <span className="font-semibold">
                    {f.entity_type} · {f.entity_id.slice(0, 8)}
                  </span>
                  <span className="ml-2 text-xs text-[var(--text-secondary)]">
                    Score {f.risk_score}/100 · {f.reason_codes.join(", ")}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    className="capitalize"
                    tone={
                      f.status === "cleared"
                        ? "positive"
                        : f.status === "confirmed_abuse"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {f.status.replace("_", " ")}
                  </Badge>
                  {f.status === "open" && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!isAdminRole || busy === f.id}
                        onClick={() =>
                          runAction(
                            { action: "resolve_fraud", flagId: f.id, decision: "cleared" },
                            f.id,
                            "Cleared false positive."
                          )
                        }
                      >
                        Clear
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={!isAdminRole || busy === f.id}
                        onClick={() =>
                          runAction(
                            {
                              action: "resolve_fraud",
                              flagId: f.id,
                              decision: "confirmed_abuse",
                              notes: "Confirmed bot/inorganic views",
                            },
                            f.id,
                            "Confirmed abuse — earnings clawed back to escrow."
                          )
                        }
                      >
                        Clawback Earnings
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* KYC / KYB Verification Queue */}
      <Card className="p-6">
        <h2 className="mb-4 text-base font-semibold">
          KYC / KYB Verification Queue ({verificationRequests.length})
        </h2>
        {verificationRequests.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No KYC/KYB verification requests yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {verificationRequests.map((v) => (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">@{v.username}</span>
                    <Badge tone="neutral">{v.subject_type === "creator_kyc" ? "Creator KYC" : "Brand KYB"}</Badge>
                    <Badge
                      className="capitalize"
                      tone={
                        v.status === "approved"
                          ? "positive"
                          : v.status === "rejected"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {v.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {v.legal_name} · Tax ID {v.tax_id_masked} ·{" "}
                    <a
                      href={v.document_url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[var(--accent)] hover:underline"
                    >
                      Inspect Document
                    </a>
                  </p>
                </div>
                {v.status === "pending" && (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!isAdminRole || busy === v.id}
                      onClick={() =>
                        runAction(
                          { action: "review_verification", requestId: v.id, decision: "approved" },
                          v.id,
                          "Verification approved."
                        )
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={!isAdminRole || busy === v.id}
                      onClick={() =>
                        runAction(
                          {
                            action: "review_verification",
                            requestId: v.id,
                            decision: "rejected",
                            notes: "Please upload a clearer government/business document.",
                          },
                          v.id,
                          "Verification rejected."
                        )
                      }
                    >
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Support & Dispute Tickets */}
      <Card className="p-6">
        <h2 className="mb-4 text-base font-semibold">
          Support &amp; Dispute Tickets ({supportTickets.length})
        </h2>
        {supportTickets.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No open support tickets.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {supportTickets.map((t) => (
              <div key={t.id} className="space-y-2 py-4 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-semibold">{t.subject}</span>
                    <span className="ml-2 inline-block text-xs text-[var(--text-secondary)]">
                      @{t.username} · {t.category.toUpperCase()}
                    </span>
                  </div>
                  <Badge
                    className="shrink-0 capitalize"
                    tone={
                      t.status === "resolved" || t.status === "closed"
                        ? "positive"
                        : "warning"
                    }
                  >
                    {t.status.replace("_", " ")}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{t.message}</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id={`ticket-reply-${t.id}`}
                    name={`ticket-reply-${t.id}`}
                    aria-label="Support ticket response"
                    value={ticketReplies[t.id] ?? t.admin_response ?? ""}
                    onChange={(e) =>
                      setTicketReplies((prev) => ({ ...prev, [t.id]: e.target.value }))
                    }
                    placeholder="Write support response..."
                    className="h-9 w-full shrink-0 text-xs sm:w-auto sm:flex-1"
                  />
                  <Button
                    size="sm"
                    disabled={!isAdminRole || busy === t.id || !(ticketReplies[t.id] ?? "").trim()}
                    onClick={() =>
                      runAction(
                        {
                          action: "reply_ticket",
                          ticketId: t.id,
                          status: "resolved",
                          response: (ticketReplies[t.id] ?? "").trim(),
                        },
                        t.id,
                        "Ticket reply sent & marked resolved."
                      )
                    }
                  >
                    Reply &amp; Resolve
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Login, Auth & Security Event Logs */}
      <Card className="p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">
              Login &amp; Security Event Logs ({filteredAuthEvents.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Captures logins, failures, Google OAuth callbacks, magic links, logouts, password changes, and 403 RBAC denials.
            </p>
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl bg-[var(--bg-subtle)] p-1 text-xs">
            {(
              [
                { id: "all", label: "All" },
                { id: "failed", label: "Failed / Denied" },
                { id: "oauth", label: "OAuth" },
                { id: "security", label: "Security" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setAuthFilter(f.id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-medium transition-colors ${
                  authFilter === f.id
                    ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {filteredAuthEvents.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No matching auth events recorded yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] text-xs">
            {filteredAuthEvents.map((ev) => (
              <div key={ev.id} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      className="capitalize"
                      tone={
                        ev.event_type.includes("failed") || ev.event_type === "role_denied"
                          ? "danger"
                          : ev.event_type.includes("success") || ev.event_type === "onboarding_completed"
                          ? "positive"
                          : "neutral"
                      }
                    >
                      {ev.event_type.replaceAll("_", " ")}
                    </Badge>
                    <span className="font-medium">{ev.email_masked ?? "anonymous"}</span>
                    {ev.provider && (
                      <span className="uppercase text-[10px] text-[var(--text-secondary)]">
                        {ev.provider}
                      </span>
                    )}
                  </div>
                  {ev.error_message && (
                    <p className="text-[11px] text-[var(--status-danger)]">{ev.error_message}</p>
                  )}
                </div>
                <div className="shrink-0 text-[11px] text-[var(--text-secondary)] sm:text-right">
                  <span>{ev.ip_address ?? "local"}</span>
                  {ev.country_code ? ` · ${ev.country_code}` : ""}
                  {" · "}
                  {new Date(ev.created_at).toLocaleString("en-IN")}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* System Runtime & Webhook Error Logs */}
      <Card className="p-5 sm:p-6">
        <h2 className="mb-3 text-base font-semibold">
          System &amp; Webhook Error Logs ({systemErrorLogs.length})
        </h2>
        {systemErrorLogs.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No runtime or webhook errors logged.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] text-xs">
            {systemErrorLogs.map((log) => (
              <div key={log.id} className="space-y-1 py-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <Badge
                      className="shrink-0 capitalize"
                      tone={log.severity === "warn" ? "warning" : "danger"}
                    >
                      {log.severity}
                    </Badge>
                    <span className="font-mono font-medium">{log.source}</span>
                    {log.route && (
                      <span className="break-all text-[var(--text-secondary)]">{log.route}</span>
                    )}
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--text-secondary)] sm:text-right">
                    {new Date(log.created_at).toLocaleString("en-IN")}
                  </span>
                </div>
                <p className="break-words text-[var(--text-primary)]">{log.message}</p>
                {log.digest && (
                  <p className="font-mono text-[10px] text-[var(--text-secondary)]">
                    digest: {log.digest}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Recent Audit Logs */}
      <Card className="p-6">
        <h2 className="mb-3 text-base font-semibold">Recent Audit Trail</h2>
        {auditLogs.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">No audit events recorded yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <span className="font-mono font-medium">{log.action}</span>
                <span className="shrink-0 text-[var(--text-secondary)]">
                  {log.entity_type} · {new Date(log.created_at).toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

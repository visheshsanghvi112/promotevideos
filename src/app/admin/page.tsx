import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { AdminOpsClient } from "@/components/admin-ops-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getViewerSession();

  if (!session.user || session.mode !== "live") {
    return (
      <AppShell session={session}>
        <Card className="p-8 text-center">
          <p className="text-sm font-medium">
            Sign in with an authorized operator account to inspect ledger reconciliation.
          </p>
          <Link href="/auth" className="mt-4 inline-block">
            <Button>Sign in</Button>
          </Link>
        </Card>
      </AppShell>
    );
  }

  if (session.user.role !== "admin") {
    return (
      <AppShell session={session}>
        <Card className="p-8 text-center">
          <p className="text-sm font-semibold">Admin Access Restricted</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            This financial ledger &amp; moderation console is restricted to authorized Velo administrators.
          </p>
          <Link href="/" className="mt-4 inline-block">
            <Button variant="outline">Back to Home</Button>
          </Link>
        </Card>
      </AppShell>
    );
  }

  const admin = createAdminSupabase();
  let reconciliation = { totalDebitsMinor: 0, totalCreditsMinor: 0, balanced: true, entryCount: 0 };
  let withdrawals: {
    id: string;
    amount_minor: number;
    rail: string;
    destination_masked: string;
    status: string;
    username: string;
  }[] = [];
  let pendingBalances: { userId: string; username: string; balanceMinor: number }[] = [];
  let fraudFlags: {
    id: string;
    entity_type: string;
    entity_id: string;
    risk_score: number;
    reason_codes: string[];
    status: string;
    created_at: string;
  }[] = [];
  let auditLogs: {
    id: string;
    action: string;
    entity_type: string;
    entity_id: string | null;
    created_at: string;
  }[] = [];
  let proofQueue: {
    id: string;
    platform: string;
    postUrl: string;
    status: string;
    currentViews: number;
    reportedViews: number;
    proofScreenshotUrl: string | null;
    username: string;
    campaignTitle: string;
  }[] = [];

  if (admin) {
    const [{ data: entries }, { data: wds }, { data: pends }, { data: flags }, { data: logs }, { data: subs }] =
      await Promise.all([
        admin.from("ledger_entries").select("direction, amount_minor"),
        admin
          .from("withdrawal_requests")
          .select("id, amount_minor, rail, destination_masked, status, profiles(username)")
          .order("created_at", { ascending: false })
          .limit(30),
        admin
          .from("wallet_accounts")
          .select("owner_id, balance_minor, profiles:owner_id(username)")
          .eq("owner_type", "user")
          .eq("bucket", "pending")
          .gt("balance_minor", 0),
        admin.from("fraud_flags").select("*").order("created_at", { ascending: false }).limit(20),
        admin
          .from("audit_logs")
          .select("id, action, entity_type, entity_id, created_at")
          .order("created_at", { ascending: false })
          .limit(20),
        admin
          .from("content_submissions")
          .select("id, platform, post_url, status, current_views, reported_views, proof_screenshot_url, profiles(username), campaigns(title)")
          .neq("platform", "youtube")
          .in("status", ["pending_review", "approved", "tracking"])
          .order("updated_at", { ascending: false })
          .limit(25),
      ]);

    let debits = 0;
    let credits = 0;
    for (const e of entries ?? []) {
      if (e.direction === "debit") debits += Number(e.amount_minor);
      else credits += Number(e.amount_minor);
    }
    reconciliation = {
      totalDebitsMinor: debits,
      totalCreditsMinor: credits,
      balanced: debits === credits,
      entryCount: (entries ?? []).length,
    };

    withdrawals = (wds ?? []).map((w) => {
      const prof = Array.isArray(w.profiles) ? w.profiles[0] : w.profiles;
      return {
        id: w.id,
        amount_minor: Number(w.amount_minor ?? 0),
        rail: w.rail,
        destination_masked: w.destination_masked,
        status: w.status,
        username: prof?.username ?? "creator",
      };
    });

    pendingBalances = (pends ?? []).map((p) => {
      const prof = Array.isArray(p.profiles) ? p.profiles[0] : p.profiles;
      return {
        userId: p.owner_id,
        username: prof?.username ?? "creator",
        balanceMinor: Number(p.balance_minor ?? 0),
      };
    });

    fraudFlags = flags ?? [];
    auditLogs = logs ?? [];
    proofQueue = (subs ?? []).map((s) => {
      const prof = Array.isArray(s.profiles) ? s.profiles[0] : s.profiles;
      const camp = Array.isArray(s.campaigns) ? s.campaigns[0] : s.campaigns;
      return {
        id: s.id,
        platform: s.platform,
        postUrl: s.post_url,
        status: s.status,
        currentViews: Number(s.current_views ?? 0),
        reportedViews: Number(s.reported_views ?? 0),
        proofScreenshotUrl: s.proof_screenshot_url ?? null,
        username: prof?.username ?? "creator",
        campaignTitle: camp?.title ?? "Campaign",
      };
    });
  }

  return (
    <AppShell session={session}>
      <AdminOpsClient
        isAdminRole={session.user.role === "admin"}
        reconciliation={reconciliation}
        withdrawals={withdrawals}
        pendingBalances={pendingBalances}
        proofQueue={proofQueue}
        fraudFlags={fraudFlags}
        auditLogs={auditLogs}
      />
    </AppShell>
  );
}

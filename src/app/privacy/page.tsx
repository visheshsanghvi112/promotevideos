import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const session = await getViewerSession();
  return (
    <AppShell session={session}>
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">Privacy Policy</h1>
        <Card className="space-y-4 p-6 text-sm leading-relaxed text-[var(--text-secondary)]">
          <p>
            <strong className="text-[var(--text-primary)]">1. Data Collected:</strong> We store your account profile, verified social handles, campaign participation records, uploaded Insights proofs, and double-entry wallet ledger transactions inside PostgreSQL with row-level security.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">2. Privacy Controls:</strong> Creators can enable <em>Private Profile</em> in Settings to mask usernames (e.g., r***n) across public leaderboards and directories.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">3. Retention &amp; Soft Deletion:</strong> You can request soft account deletion (7-day grace window) in Account Settings. Financial ledger and audit trail records are retained in anonymized form for statutory compliance.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}

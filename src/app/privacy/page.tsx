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
            <strong className="text-[var(--text-primary)]">1. Data Collected:</strong> We store your account profile, verified social handles, campaign participation records, uploaded Insights proofs, masked KYC/KYB identifiers, support tickets, and double-entry wallet ledger transactions inside PostgreSQL with row-level security.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">2. Privacy Controls:</strong> Creators can enable <em>Private Profile</em> in Settings to mask usernames (e.g., r***n) across public leaderboards and directories, and control email vs in-app notifications.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">3. Payment Data:</strong> Velo never stores full bank credentials or card numbers. Payout destinations are masked after submission and processed directly through Razorpay.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">4. Retention &amp; 7-Day Deletion:</strong> You can request account deletion from Settings with a 7-day grace window to cancel. Once due, our scheduled job anonymizes personal profile fields while retaining immutable financial ledger entries strictly for audit and statutory compliance.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}

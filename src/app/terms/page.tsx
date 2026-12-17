import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function TermsPage() {
  const session = await getViewerSession();
  return (
    <AppShell session={session}>
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">Terms of Service</h1>
        <Card className="space-y-4 p-6 text-sm leading-relaxed text-[var(--text-secondary)]">
          <p>
            <strong className="text-[var(--text-primary)]">1. Marketplace Scope:</strong> Velo connects brands funding performance campaigns with verified creators publishing original short-form and B2B social content.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">2. Authentic Engagement:</strong> Purchased views, view bots, stolen clips, duplicate URL submissions, or misleading brand claims are prohibited and subject to clawback review under our human-moderated fraud queue.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">3. Disclosures &amp; Brand Safety:</strong> Creators must follow campaign deliverables, platform rules, and paid partnership tags (e.g., #ad) on every submission.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">4. Escrow &amp; Settlements:</strong> Prototype campaign funding runs on Razorpay Test Mode. Verified payouts remain subject to campaign caps, remaining escrow pool, and verification holding periods.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}

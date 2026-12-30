import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function TermsPage() {
  const session = await getViewerSession();
  const isLive = session.envStatus.razorpayMode === "live";
  return (
    <AppShell session={session}>
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight">Terms of Service</h1>
        <Card className="space-y-4 p-6 text-sm leading-relaxed text-[var(--text-secondary)]">
          <p>
            <strong className="text-[var(--text-primary)]">1. Marketplace Scope:</strong> Velo connects brands funding performance campaigns with verified creators publishing original short-form and B2B social content under strictly separated Creator and Brand accounts.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">2. Authentic Engagement:</strong> Purchased views, view bots, stolen clips, duplicate URL submissions, or misleading claims are prohibited and subject to clawback review and reputation score penalties under our human-moderated fraud queue.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">3. Disclosures &amp; Brand Safety:</strong> Creators must follow campaign deliverables, platform rules, and paid partnership tags (e.g., #ad) on every submission.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">4. Escrow, Fees &amp; Settlements:</strong>{" "}
            {isLive
              ? "Campaign escrow funding and creator withdrawals settle via Razorpay in INR."
              : "This environment currently runs Razorpay Test Mode; production launches settle live INR via Razorpay."}{" "}
            Brands pay a 10% platform fee plus applicable GST on fee. Verified creator payouts remain subject to campaign caps, remaining escrow pool, T+7 verification holds, and applicable tax/TDS requirements.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">5. Verification &amp; Referrals:</strong> Higher payout limits and Brand invoicing may require KYC/KYB verification. Referral bonuses unlock only after a referred creator completes a genuine, verified first payout; self-referrals are void.
          </p>
          <p>
            <strong className="text-[var(--text-primary)]">6. Disputes &amp; Appeals:</strong> Creators may appeal rejected clips directly from the campaign page or open a ticket in Support &amp; Disputes for payout and account issues.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}

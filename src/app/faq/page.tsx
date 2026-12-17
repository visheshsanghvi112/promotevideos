import { AppShell } from "@/components/app-shell";
import { Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";

export const dynamic = "force-dynamic";

const FAQS = [
  {
    q: "How are creator earnings calculated?",
    a: "Velo uses cumulative delta math in integer minor units (paise): floor(eligible_views × CPM / 1,000), minus already accrued earnings, bounded by per-submission caps, per-creator caps, and remaining campaign escrow. Duplicate tracking snapshots are blocked by idempotency keys.",
  },
  {
    q: "How are YouTube vs Instagram views tracked?",
    a: "YouTube videos and Shorts sync automatically via YouTube Data API v3. Instagram Reels, TikTok, and LinkedIn posts support Creator Insights Screenshot Proof uploads — once reviewed by the Brand or Admin, verified views accrue directly into the ACID ledger.",
  },
  {
    q: "Why are earnings in Pending Hold (T+7) before Available?",
    a: "To protect brands and creators against bot view corrections or platform takedowns, newly accrued earnings wait in a Pending bucket for verification hold release before moving to Available for UPI, IMPS, or Test USDC withdrawal (min ₹500).",
  },
  {
    q: "How does brand funding & GST invoicing work?",
    a: "Brands create a campaign in Brand Studio, fund the escrow pool (+10% platform fee + 18% GST on fee) via Razorpay Checkout, and immediately unlock a downloadable GST invoice and Moderation Inbox. Unspent escrow refunds back to Brand wallet credit when ended early.",
  },
];

export default async function FaqPage() {
  const session = await getViewerSession();
  return (
    <AppShell session={session}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Help Center &amp; Transparency FAQ</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Clear financial rules, tracking policies, and marketplace mechanics for creators and brands.
          </p>
        </div>

        <div className="space-y-4">
          {FAQS.map((item) => (
            <Card key={item.q} className="p-5">
              <h2 className="text-base font-semibold">{item.q}</h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">{item.a}</p>
            </Card>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

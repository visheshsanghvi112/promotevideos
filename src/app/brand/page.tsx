import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, SlidersHorizontal } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { RoleRestrictedCard } from "@/components/ui/role-restricted-card";
import { getViewerSession } from "@/lib/data-service";
import { formatMoney } from "@/lib/format";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function BrandDashboardPage() {
  const session = await getViewerSession();

  if (session.user && !session.user.onboardingCompleted) {
    redirect("/onboarding");
  }

  if (session.user && session.user.role === "creator") {
    return (
      <AppShell session={session}>
        <RoleRestrictedCard requiredRole="brand" currentRole="creator" />
      </AppShell>
    );
  }

  let campaigns: {
    id: string;
    slug: string;
    title: string;
    status: string;
    cpm_minor: number;
    currency: "INR" | "USD";
    funded_pool_minor: number;
    remaining_pool_minor: number;
    pending_reviews: number;
  }[] = [];
  let orgCreditMinor = 0;

  if (session.user && session.mode === "live") {
    const admin = createAdminSupabase();
    if (admin) {
      const { data: memberships } = await admin
        .from("org_members")
        .select("org_id")
        .eq("user_id", session.user.id);

      const orgIds = (memberships ?? []).map((m) => m.org_id);
      if (orgIds.length > 0) {
        const [{ data: rows }, { data: orgWallets }] = await Promise.all([
          admin
            .from("campaigns")
            .select("id, slug, title, status, cpm_minor, currency, campaign_budgets(funded_pool_minor, remaining_pool_minor)")
            .in("org_id", orgIds)
            .order("created_at", { ascending: false }),
          admin
            .from("wallet_accounts")
            .select("balance_minor")
            .eq("owner_type", "organization")
            .eq("bucket", "available")
            .eq("currency", "INR")
            .in("owner_id", orgIds),
        ]);

        orgCreditMinor = (orgWallets ?? []).reduce(
          (sum, w) => sum + Number(w.balance_minor ?? 0),
          0
        );

        const campIds = (rows ?? []).map((r) => r.id);
        const { data: pendingSubs } = campIds.length
          ? await admin
              .from("content_submissions")
              .select("campaign_id")
              .in("campaign_id", campIds)
              .eq("status", "pending_review")
          : { data: [] };

        const pendingMap = new Map<string, number>();
        for (const s of pendingSubs ?? []) {
          pendingMap.set(s.campaign_id, (pendingMap.get(s.campaign_id) ?? 0) + 1);
        }

        campaigns = (rows ?? []).map((r) => {
          const b = Array.isArray(r.campaign_budgets) ? r.campaign_budgets[0] : r.campaign_budgets;
          return {
            id: r.id,
            slug: r.slug,
            title: r.title,
            status: r.status,
            cpm_minor: Number(r.cpm_minor ?? 0),
            currency: r.currency,
            funded_pool_minor: Number(b?.funded_pool_minor ?? 0),
            remaining_pool_minor: Number(b?.remaining_pool_minor ?? 0),
            pending_reviews: pendingMap.get(r.id) ?? 0,
          };
        });
      }
    }
  }

  return (
    <AppShell session={session}>
      <div className="space-y-6">
        <PageHeader
          title="Brand Studio"
          subtitle="Self-serve campaign creation, Razorpay Checkout escrow funding, and clip moderation."
          actions={
            <Link href="/brand/new">
              <Button variant="primary">
                <Plus className="h-4 w-4" aria-hidden="true" />
                New Campaign
              </Button>
            </Link>
          }
        />

        {session.user && orgCreditMinor > 0 && (
          <Card className="flex flex-col gap-3 border-[var(--status-positive)]/30 bg-[var(--status-positive-bg)]/40 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--status-positive)]">
                Refunded Brand Credit Available: {formatMoney(orgCreditMinor, "INR")}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Apply this refunded escrow balance directly to any active or pending campaign inside its Moderate &amp; Fund page (₹0 extra platform fee).
              </p>
            </div>
            <Link href="/brand/new" className="shrink-0">
              <Button size="sm" variant="outline">
                Launch Campaign
              </Button>
            </Link>
          </Card>
        )}

        {!session.user ? (
          <Card className="p-8 text-center">
            <p className="text-sm font-medium">Sign in to manage brand campaigns and review creator clips.</p>
            <Link href="/auth?tab=register" className="mt-4 inline-block">
              <Button>Sign in as Brand</Button>
            </Link>
          </Card>
        ) : campaigns.length === 0 ? (
          <Card className="p-10 text-center">
            <p className="text-sm font-medium">No campaigns created under your brand workspace yet.</p>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Launch a campaign and fund it using your Razorpay Test API key in under 2 minutes.
            </p>
            <Link href="/brand/new" className="mt-4 inline-block">
              <Button>Launch your first campaign</Button>
            </Link>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {campaigns.map((c) => {
              const spentPct =
                c.funded_pool_minor > 0
                  ? Math.min(100, Math.round(((c.funded_pool_minor - c.remaining_pool_minor) / c.funded_pool_minor) * 100))
                  : 0;
              return (
                <Card key={c.id} interactive className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Badge className="capitalize" tone={c.status === "active" ? "positive" : "warning"}>
                        {c.status.replace("_", " ")}
                      </Badge>
                      {c.pending_reviews > 0 && (
                        <Badge tone="accent">{c.pending_reviews} pending review</Badge>
                      )}
                    </div>
                    <h2 className="mt-3 text-base font-semibold tracking-tight">{c.title}</h2>
                    <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                      CPM {formatMoney(c.cpm_minor, c.currency)} · Remaining{" "}
                      {formatMoney(c.remaining_pool_minor, c.currency)} /{" "}
                      {formatMoney(c.funded_pool_minor, c.currency)}
                    </p>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${spentPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-[var(--border-hairline)] pt-4">
                    <Link href={`/brand/campaigns/${c.id}`} className="flex-1">
                      <Button variant="primary" size="sm" className="w-full">
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Moderate &amp; Fund
                      </Button>
                    </Link>
                    <Link href={`/campaigns/${c.slug}`}>
                      <Button variant="outline" size="sm">
                        Public View
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

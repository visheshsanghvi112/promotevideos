import { CheckCircle2, XCircle } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Card } from "@/components/ui/card";
import { getViewerSession } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const session = await getViewerSession();
  const items = [
    {
      name: "Supabase Project URL & Anon Key",
      ok: session.envStatus.supabase,
      detail: "Free Tier PostgreSQL, Auth, and Storage (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)",
    },
    {
      name: "Supabase Service Role Key",
      ok: session.envStatus.supabaseAdmin,
      detail: "Server-only ACID ledger RPC execution (SUPABASE_SERVICE_ROLE_KEY)",
    },
    {
      name: "Razorpay Test API Keys",
      ok: session.envStatus.razorpayTest,
      detail: "Test Mode campaign escrow checkout (NEXT_PUBLIC_RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET)",
    },
    {
      name: "YouTube Data API v3 Key (Optional)",
      ok: session.envStatus.youtubeApi,
      detail: "Live public viewCount fetching (10,000 free units/day; falls back to test growth sync if unset)",
    },
  ];

  return (
    <AppShell session={session}>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Free-Tier Prototype Setup</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Live environment status for your local Next.js + Supabase Free + Razorpay Test Mode connection.
          </p>
        </div>

        <Card className="divide-y divide-[var(--border-hairline)]">
          {items.map((item) => (
            <div key={item.name} className="flex items-start justify-between gap-4 p-4">
              <div>
                <p className="text-sm font-semibold">{item.name}</p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{item.detail}</p>
              </div>
              {item.ok ? (
                <Badge tone="positive">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Connected
                </Badge>
              ) : (
                <Badge tone="warning">
                  <XCircle className="h-3.5 w-3.5" />
                  Not set
                </Badge>
              )}
            </div>
          ))}
        </Card>

        <Card className="space-y-3 p-5 text-sm">
          <h2 className="font-semibold">3-Step Connection Checklist</h2>
          <ol className="list-decimal space-y-2 pl-5 text-[var(--text-secondary)]">
            <li>
              Create a free Supabase project at <code className="text-[var(--text-primary)]">supabase.com</code> and run{" "}
              <code className="text-[var(--text-primary)]">supabase/migrations/001_initial_schema.sql</code> followed by{" "}
              <code className="text-[var(--text-primary)]">002_acid_ledger_functions.sql</code> in the SQL Editor.
            </li>
            <li>
              Switch <code className="text-[var(--text-primary)]">dashboard.razorpay.com</code> to <strong>Test Mode</strong> and generate your{" "}
              <code className="text-[var(--text-primary)]">rzp_test_...</code> Key ID and Secret.
            </li>
            <li>
              Copy <code className="text-[var(--text-primary)]">.env.example</code> to{" "}
              <code className="text-[var(--text-primary)]">.env.local</code>, paste the keys, and restart <code className="text-[var(--text-primary)]">npm run dev</code>.
            </li>
          </ol>
        </Card>
      </div>
    </AppShell>
  );
}

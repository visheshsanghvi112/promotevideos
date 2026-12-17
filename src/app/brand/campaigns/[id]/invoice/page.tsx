import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/print-button";
import { Card } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";
import { createAdminSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function BrandInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const admin = createAdminSupabase();
  if (!admin) notFound();

  const { data: orders } = await admin
    .from("payment_orders")
    .select("*, campaigns(title), organizations(name, gstin, billing_address)")
    .eq("campaign_id", id)
    .eq("status", "paid")
    .order("created_at", { ascending: false });

  const order = orders?.[0];
  if (!order) notFound();

  const camp = Array.isArray(order.campaigns) ? order.campaigns[0] : order.campaigns;
  const org = Array.isArray(order.organizations) ? order.organizations[0] : order.organizations;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-10">
      <div className="mx-auto max-w-2xl space-y-4">
        <div className="flex items-center justify-between print:hidden">
          <Link
            href={`/brand/campaigns/${id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Campaign
          </Link>
          <PrintButton />
        </div>

        <Card className="space-y-6 p-8">
          <div className="flex items-start justify-between border-b border-[var(--border-hairline)] pb-6">
            <div>
              <p className="text-lg font-semibold">TAX INVOICE (PROTOTYPE)</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Invoice #{order.id.slice(0, 8).toUpperCase()} ·{" "}
                {new Date(order.created_at).toLocaleDateString("en-IN")}
              </p>
            </div>
            <div className="text-right text-xs">
              <p className="font-semibold">Velo Marketplace Technologies</p>
              <p className="text-[var(--text-secondary)]">SAC 998361 — Advertising Services</p>
            </div>
          </div>

          <div className="grid gap-4 text-xs sm:grid-cols-2">
            <div>
              <p className="text-[var(--text-secondary)]">Billed To</p>
              <p className="mt-1 font-semibold">{org?.name ?? "Brand Workspace"}</p>
              <p className="text-[var(--text-secondary)]">
                GSTIN: {org?.gstin || "Unregistered / Test Mode"}
              </p>
              {org?.billing_address && (
                <p className="text-[var(--text-secondary)]">{org.billing_address}</p>
              )}
            </div>
            <div className="sm:text-right">
              <p className="text-[var(--text-secondary)]">Razorpay References</p>
              <p className="mt-1 font-mono text-[11px]">{order.provider_order_id}</p>
              <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                {order.provider_payment_id ?? "Settled"}
              </p>
            </div>
          </div>

          <table className="w-full text-left text-sm">
            <thead className="border-y border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
              <tr>
                <th className="py-2 font-medium">Description</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)] tabular-nums">
              <tr>
                <td className="py-3">Creator Reward Escrow Pool ({camp?.title})</td>
                <td className="py-3 text-right">{formatMoney(Number(order.pool_minor), "INR")}</td>
              </tr>
              <tr>
                <td className="py-3">Platform Service Fee (10%)</td>
                <td className="py-3 text-right">{formatMoney(Number(order.fee_minor), "INR")}</td>
              </tr>
              <tr>
                <td className="py-3">IGST / CGST+SGST (18% on Platform Fee)</td>
                <td className="py-3 text-right">{formatMoney(Number(order.tax_minor), "INR")}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="border-t border-[var(--border-hairline)] text-base font-semibold tabular-nums">
                <td className="pt-4">Total Paid (INR)</td>
                <td className="pt-4 text-right">{formatMoney(Number(order.total_minor), "INR")}</td>
              </tr>
            </tfoot>
          </table>
        </Card>
      </div>
    </div>
  );
}

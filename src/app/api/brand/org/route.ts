import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/rbac";

const OrgUpdateSchema = z.object({
  name: z.string().min(2).max(100),
  websiteUrl: z.string().url().optional().nullable().or(z.literal("")),
  gstin: z
    .string()
    .max(20)
    .regex(/^([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})?$/, "Invalid GSTIN format")
    .optional()
    .nullable(),
  billingAddress: z.string().max(300).optional().nullable(),
});

export async function POST(req: Request) {
  const auth = await requireRole(["brand", "admin"], "Only Brand accounts can manage organization billing.");
  if (!auth.ok) return auth.response;
  const { user, admin } = auth;

  const body = await req.json().catch(() => null);
  const parsed = OrgUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid organization billing details" },
      { status: 400 }
    );
  }

  const { data: membership } = await admin
    .from("org_members")
    .select("org_id, member_role")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!membership) {
    const slug = `brand-${user.id.slice(0, 8)}-${Date.now().toString().slice(-4)}`;
    const { data: org, error: orgErr } = await admin
      .from("organizations")
      .insert({
        owner_id: user.id,
        name: parsed.data.name.trim(),
        slug,
        website_url: parsed.data.websiteUrl || null,
        gstin: parsed.data.gstin?.toUpperCase() || null,
        billing_address: parsed.data.billingAddress || null,
      })
      .select("*")
      .single();

    if (orgErr || !org) {
      return NextResponse.json({ error: orgErr?.message ?? "Failed to create workspace" }, { status: 500 });
    }
    await admin.from("org_members").insert({
      org_id: org.id,
      user_id: user.id,
      member_role: "owner",
    });
    return NextResponse.json({ ok: true, organization: org });
  }

  if (!["owner", "finance"].includes(membership.member_role)) {
    return NextResponse.json(
      { error: "Only workspace owners or finance leads can update GST billing info." },
      { status: 403 }
    );
  }

  const { data: updated, error } = await admin
    .from("organizations")
    .update({
      name: parsed.data.name.trim(),
      website_url: parsed.data.websiteUrl || null,
      gstin: parsed.data.gstin?.toUpperCase() || null,
      billing_address: parsed.data.billingAddress || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", membership.org_id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, organization: updated });
}

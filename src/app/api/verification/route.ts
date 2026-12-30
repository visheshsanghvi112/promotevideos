import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

const SubmitVerificationSchema = z.object({
  subjectType: z.enum(["creator_kyc", "brand_kyb"]),
  legalName: z.string().trim().min(2).max(120),
  taxId: z.string().trim().min(5).max(30),
  documentUrl: z.string().url(),
  notes: z.string().max(400).optional(),
});

function maskTaxId(raw: string): string {
  const clean = raw.replace(/\s+/g, "").toUpperCase();
  if (clean.length <= 4) return "••••";
  return `${"•".repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
}

export async function GET() {
  const supabase = await createServerSupabase();
  if (!supabase) return NextResponse.json({ requests: [] });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data } = await supabase
    .from("verification_requests")
    .select("id, subject_type, legal_name, tax_id_masked, document_url, status, reviewer_notes, created_at, resolved_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  return NextResponse.json({ requests: data ?? [] });
}

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit({ key: `verify:${user.id}`, limit: 5, windowMs: 60_000 });
  if (!rl.ok) return rl.response;

  const body = await req.json().catch(() => null);
  const parsed = SubmitVerificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide legal name, PAN/GSTIN tax ID, and upload an identity/business document." },
      { status: 400 }
    );
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (parsed.data.subjectType === "brand_kyb" && profile?.role !== "brand" && profile?.role !== "admin") {
    return NextResponse.json({ error: "Only Brand accounts can submit KYB verification." }, { status: 403 });
  }

  let orgId: string | null = null;
  if (parsed.data.subjectType === "brand_kyb") {
    const { data: mem } = await admin
      .from("org_members")
      .select("org_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();
    if (!mem) {
      return NextResponse.json({ error: "Create or save your Brand organization first." }, { status: 400 });
    }
    orgId = mem.org_id;
  }

  const { data: requestRow, error } = await admin
    .from("verification_requests")
    .insert({
      subject_type: parsed.data.subjectType,
      user_id: user.id,
      org_id: orgId,
      legal_name: parsed.data.legalName,
      tax_id_masked: maskTaxId(parsed.data.taxId),
      document_url: parsed.data.documentUrl,
      notes: parsed.data.notes ?? null,
      status: "pending",
    })
    .select("id, subject_type, legal_name, tax_id_masked, status, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (parsed.data.subjectType === "creator_kyc") {
    await admin.from("profiles").update({ kyc_status: "pending", updated_at: new Date().toISOString() }).eq("id", user.id);
  } else if (orgId) {
    await admin.from("organizations").update({ kyb_status: "pending", updated_at: new Date().toISOString() }).eq("id", orgId);
  }

  return NextResponse.json({ ok: true, request: requestRow });
}

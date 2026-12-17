import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminEmail } from "@/lib/env";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const RoleSchema = z.object({
  role: z.enum(["creator", "brand", "admin"]),
});

export async function POST(req: Request) {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase is not configured yet." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = RoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  const { role } = parsed.data;

  // Never allow unprivileged users to self-promote to admin in production
  if (role === "admin") {
    const { data: currentProfile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    if (currentProfile?.role !== "admin" && !isAdminEmail(user.email)) {
      return NextResponse.json(
        { error: "Admin access requires an authorized operator account." },
        { status: 403 }
      );
    }
  }

  const { error: updateErr } = await admin
    .from("profiles")
    .update({ role, updated_at: new Date().toISOString() })
    .eq("id", user.id);

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  // Ensure brand workspace exists when switching to brand
  if (role === "brand") {
    const { data: existingOrg } = await admin
      .from("org_members")
      .select("org_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (!existingOrg) {
      const slug = `brand-${user.id.slice(0, 8)}`;
      const { data: profile } = await admin
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .single();

      const { data: org } = await admin
        .from("organizations")
        .insert({
          owner_id: user.id,
          name: `${profile?.username ?? "Brand"} Studio`,
          slug,
        })
        .select("id")
        .single();

      if (org) {
        await admin.from("org_members").insert({
          org_id: org.id,
          user_id: user.id,
          member_role: "owner",
        });
      }
    }
  }

  return NextResponse.json({ ok: true, role });
}

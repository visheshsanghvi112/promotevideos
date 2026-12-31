import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminEmail } from "@/lib/env";
import { logAuthEvent } from "@/lib/logger";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";

const RoleSchema = z.object({
  role: z.enum(["creator", "brand", "admin"]),
  orgName: z.string().min(2).max(80).optional(),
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
    return NextResponse.json({ error: "Invalid role payload" }, { status: 400 });
  }

  const { role, orgName } = parsed.data;

  const { data: currentProfile } = await admin
    .from("profiles")
    .select("role, username, onboarding_completed")
    .eq("id", user.id)
    .single();

  if (!currentProfile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const isAllowlistedAdmin = currentProfile.role === "admin" || isAdminEmail(user.email);

  if (role === "admin") {
    if (!isAllowlistedAdmin) {
      await logAuthEvent({
        admin,
        userId: user.id,
        email: user.email,
        eventType: "role_denied",
        provider: "system",
        req,
        errorMessage: "Self-promotion to admin blocked",
        metadata: { requestedRole: role, currentRole: currentProfile.role },
      });
      return NextResponse.json(
        { error: "Admin access requires an authorized operator account." },
        { status: 403 }
      );
    }
  } else if (currentProfile.onboarding_completed && currentProfile.role !== role && !isAllowlistedAdmin) {
    // Strictly isolate Creator and Brand accounts once onboarding is finalized
    await logAuthEvent({
      admin,
      userId: user.id,
      email: user.email,
      eventType: "role_denied",
      provider: "system",
      req,
      errorMessage: "Cross-workspace role switch blocked",
      metadata: { requestedRole: role, currentRole: currentProfile.role },
    });
    return NextResponse.json(
      {
        error:
          "Creator and Brand workspaces are strictly separated. Register a separate account email to use the other workspace.",
      },
      { status: 403 }
    );
  }

  const { error: updateErr } = await admin
    .from("profiles")
    .update({
      role,
      onboarding_completed: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", user.id);

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 });
  }

  // Provision brand workspace when finalizing onboarding as a brand
  if (role === "brand") {
    const { data: existingOrg } = await admin
      .from("org_members")
      .select("org_id")
      .eq("user_id", user.id)
      .limit(1)
      .maybeSingle();

    if (!existingOrg) {
      const slug = `brand-${user.id.slice(0, 8)}-${Date.now().toString().slice(-4)}`;
      const { data: org } = await admin
        .from("organizations")
        .insert({
          owner_id: user.id,
          name: orgName?.trim() || `${currentProfile.username ?? "Brand"} Studio`,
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

  await logAuthEvent({
    admin,
    userId: user.id,
    email: user.email,
    eventType: "onboarding_completed",
    provider: "system",
    req,
    metadata: { role, orgName: orgName ?? null },
  });

  return NextResponse.json({ ok: true, role, onboardingCompleted: true });
}

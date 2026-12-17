import { NextResponse } from "next/server";
import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { DEMO_CAMPAIGNS } from "@/lib/demo-data";

export async function POST() {
  const supabase = await createServerSupabase();
  const admin = createAdminSupabase();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in first to seed demo campaigns." }, { status: 401 });
  }

  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
    const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).single();
    if (profile?.role !== "admin") {
      return NextResponse.json(
        { error: "Demo seeding in production requires an authorized admin account." },
        { status: 403 }
      );
    }
  }

  const { count } = await admin.from("campaigns").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) {
    return NextResponse.json({ ok: true, seeded: 0, message: "Campaigns already exist." });
  }

  const { data: org, error: orgErr } = await admin
    .from("organizations")
    .upsert(
      {
        owner_id: user.id,
        name: "Velo Partner Brands",
        slug: `velo-partners-${user.id.slice(0, 6)}`,
        kyb_status: "verified",
      },
      { onConflict: "slug" }
    )
    .select("id")
    .single();

  if (orgErr || !org) {
    return NextResponse.json({ error: orgErr?.message ?? "Failed to create org" }, { status: 500 });
  }

  await admin.from("org_members").upsert(
    { org_id: org.id, user_id: user.id, member_role: "owner" },
    { onConflict: "org_id,user_id" }
  );

  for (const c of DEMO_CAMPAIGNS) {
    const { data: inserted } = await admin
      .from("campaigns")
      .insert({
        org_id: org.id,
        slug: c.slug,
        title: c.title,
        description: c.description,
        cover_url: c.coverUrl ?? null,
        status: "active",
        visibility: "public",
        reward_model: c.rewardModel,
        currency: "INR",
        cpm_minor: c.cpmMinor,
        fixed_reward_minor: c.fixedRewardMinor,
        min_views: c.minViews,
        max_per_submission_minor: c.maxPerSubmissionMinor,
        max_per_creator_minor: c.maxPerCreatorMinor,
        min_followers: c.minFollowers,
        platforms: c.platforms,
        niches: c.niches,
        geo_tiers: c.geoTiers,
        languages: c.languages,
        rules_markdown: c.rulesMarkdown,
        required_tags: c.requiredTags,
      })
      .select("id")
      .single();

    if (inserted) {
      await admin.from("campaign_budgets").insert({
        campaign_id: inserted.id,
        currency: "INR",
        funded_pool_minor: c.fundedPoolMinor,
        accrued_minor: 0,
        remaining_pool_minor: c.fundedPoolMinor,
      });

      const [{ data: extWalletId }, { data: escrowWalletId }] = await Promise.all([
        admin.rpc("ensure_wallet_account", {
          p_owner_type: "external",
          p_owner_id: org.id,
          p_currency: "INR",
          p_bucket: "clearing",
        }),
        admin.rpc("ensure_wallet_account", {
          p_owner_type: "campaign_escrow",
          p_owner_id: inserted.id,
          p_currency: "INR",
          p_bucket: "escrow",
        }),
      ]);

      if (extWalletId && escrowWalletId) {
        const { data: tx } = await admin
          .from("ledger_transactions")
          .insert({
            idempotency_key: `seed_${inserted.id}`,
            tx_type: "campaign_fund",
            reference_type: "campaign",
            reference_id: inserted.id,
            description: `Demo escrow seed for ${c.title}`,
          })
          .select("id")
          .single();

        if (tx) {
          await admin.from("ledger_entries").insert([
            { tx_id: tx.id, wallet_account_id: extWalletId, direction: "debit", amount_minor: c.fundedPoolMinor },
            { tx_id: tx.id, wallet_account_id: escrowWalletId, direction: "credit", amount_minor: c.fundedPoolMinor },
          ]);
        }

        await admin
          .from("wallet_accounts")
          .update({ balance_minor: c.fundedPoolMinor })
          .eq("id", escrowWalletId);
      }
    }
  }

  return NextResponse.json({ ok: true, seeded: DEMO_CAMPAIGNS.length });
}

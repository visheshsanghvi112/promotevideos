import { createServerSupabase, createAdminSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured, getPublicEnvStatus, isAdminEmail } from "@/lib/env";
import type { CampaignDTO } from "@/lib/types";

export interface ViewerSession {
  mode: "live" | "preview";
  envStatus: ReturnType<typeof getPublicEnvStatus>;
  user: {
    id: string;
    email: string;
    username: string;
    displayName: string;
    role: "creator" | "brand" | "admin";
    onboardingCompleted: boolean;
    canAccessAdmin: boolean;
    avatarUrl: string | null;
    bio: string;
    telegramHandle: string | null;
    upiId: string | null;
    isPrivateProfile: boolean;
    notificationMode: string;
    xpPoints: number;
    reputationScore: number;
    kycStatus: "unverified" | "pending" | "verified";
    referralCode: string | null;
    deletionRequestedAt: string | null;
  } | null;
  wallet: {
    currency: "INR";
    availableMinor: number;
    pendingMinor: number;
    reservedMinor: number;
    clearingMinor: number;
  };
  unreadNotifications: number;
}

export async function getViewerSession(): Promise<ViewerSession> {
  const envStatus = getPublicEnvStatus();
  if (!isSupabaseConfigured()) {
    return {
      mode: "preview",
      envStatus,
      user: null,
      wallet: {
        currency: "INR",
        availableMinor: 0,
        pendingMinor: 0,
        reservedMinor: 0,
        clearingMinor: 0,
      },
      unreadNotifications: 0,
    };
  }

  const supabase = await createServerSupabase();
  if (!supabase) {
    return {
      mode: "preview",
      envStatus,
      user: null,
      wallet: { currency: "INR", availableMinor: 0, pendingMinor: 0, reservedMinor: 0, clearingMinor: 0 },
      unreadNotifications: 0,
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      mode: "live",
      envStatus,
      user: null,
      wallet: { currency: "INR", availableMinor: 0, pendingMinor: 0, reservedMinor: 0, clearingMinor: 0 },
      unreadNotifications: 0,
    };
  }

  const [{ data: profile }, { data: wallets }, { count: unreadCount }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("wallet_accounts")
      .select("bucket, balance_minor")
      .eq("owner_type", "user")
      .eq("owner_id", user.id)
      .eq("currency", "INR"),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("is_read", false),
  ]);

  const bucketMap = new Map<string, number>(
    (wallets ?? []).map((w) => [w.bucket, Number(w.balance_minor ?? 0)])
  );

  return {
    mode: "live",
    envStatus,
    user: {
      id: user.id,
      email: user.email ?? "",
      username: profile?.username ?? user.email?.split("@")[0] ?? "creator",
      displayName: profile?.display_name ?? profile?.username ?? "Creator",
      role: (profile?.role as "creator" | "brand" | "admin") ?? "creator",
      onboardingCompleted: Boolean(profile?.onboarding_completed ?? true),
      canAccessAdmin: profile?.role === "admin" || isAdminEmail(user.email),
      avatarUrl: profile?.avatar_url ?? null,
      bio: profile?.bio ?? "",
      telegramHandle: profile?.telegram_handle ?? null,
      upiId: profile?.upi_id ?? null,
      isPrivateProfile: Boolean(profile?.is_private_profile),
      notificationMode: profile?.notification_mode ?? "in_app_and_email",
      xpPoints: Number(profile?.xp_points ?? 0),
      reputationScore: Number(profile?.reputation_score ?? 100),
      kycStatus: (profile?.kyc_status as "unverified" | "pending" | "verified") ?? "unverified",
      referralCode: profile?.referral_code ?? null,
      deletionRequestedAt: profile?.deletion_requested_at ?? null,
    },
    wallet: {
      currency: "INR",
      availableMinor: bucketMap.get("available") ?? 0,
      pendingMinor: bucketMap.get("pending") ?? 0,
      reservedMinor: bucketMap.get("reserved") ?? 0,
      clearingMinor: bucketMap.get("withdrawal_clearing") ?? 0,
    },
    unreadNotifications: unreadCount ?? 0,
  };
}

export async function listPublicCampaigns(): Promise<CampaignDTO[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }

  const supabase = createAdminSupabase() ?? (await createServerSupabase());
  if (!supabase) return [];

  const { data: rows, error } = await supabase
    .from("campaigns")
    .select(
      `
      *,
      organizations(name),
      campaign_budgets(funded_pool_minor, accrued_minor, remaining_pool_minor)
    `
    )
    .in("status", ["active", "budget_exhausted", "ended", "completed"])
    .eq("visibility", "public")
    .order("created_at", { ascending: false });

  if (error || !rows || rows.length === 0) {
    return [];
  }

  const campaignIds = rows.map((r) => r.id);
  const { data: subs } = await supabase
    .from("content_submissions")
    .select("campaign_id, status, current_views, eligible_views")
    .in("campaign_id", campaignIds);

  const statsMap = new Map<
    string,
    { totalViews: number; payableViews: number; submissionsCount: number; approvedCount: number }
  >();
  for (const s of subs ?? []) {
    const cur = statsMap.get(s.campaign_id) ?? {
      totalViews: 0,
      payableViews: 0,
      submissionsCount: 0,
      approvedCount: 0,
    };
    cur.totalViews += Number(s.current_views ?? 0);
    cur.payableViews += Number(s.eligible_views ?? 0);
    cur.submissionsCount += 1;
    if (["approved", "tracking", "completed"].includes(s.status)) {
      cur.approvedCount += 1;
    }
    statsMap.set(s.campaign_id, cur);
  }

  return rows.map((r) => {
    const budget = Array.isArray(r.campaign_budgets) ? r.campaign_budgets[0] : r.campaign_budgets;
    const org = Array.isArray(r.organizations) ? r.organizations[0] : r.organizations;
    const st = statsMap.get(r.id) ?? {
      totalViews: 0,
      payableViews: 0,
      submissionsCount: 0,
      approvedCount: 0,
    };
    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      brandName: org?.name ?? "Verified Brand",
      description: r.description,
      coverUrl: r.cover_url,
      status: r.status,
      visibility: (r.visibility as "public" | "invite_only") ?? "public",
      rewardModel: r.reward_model,
      currency: r.currency,
      cpmMinor: Number(r.cpm_minor ?? 0),
      fixedRewardMinor: Number(r.fixed_reward_minor ?? 0),
      minViews: Number(r.min_views ?? 0),
      maxPerSubmissionMinor: Number(r.max_per_submission_minor ?? 0),
      maxPerCreatorMinor: Number(r.max_per_creator_minor ?? 0),
      minFollowers: Number(r.min_followers ?? 0),
      platforms: r.platforms ?? [],
      niches: r.niches ?? [],
      geoTiers: r.geo_tiers ?? [],
      languages: r.languages ?? [],
      rulesMarkdown: r.rules_markdown ?? "",
      requiredTags: r.required_tags ?? [],
      requireDraftApproval: Boolean(r.require_draft_approval),
      destinationUrl: r.destination_url ?? null,
      assetLinks: Array.isArray(r.asset_links) ? r.asset_links : [],
      fundedPoolMinor: Number(budget?.funded_pool_minor ?? 0),
      accruedMinor: Number(budget?.accrued_minor ?? 0),
      remainingPoolMinor: Number(budget?.remaining_pool_minor ?? 0),
      totalViews: st.totalViews,
      payableViews: st.payableViews,
      submissionsCount: st.submissionsCount,
      approvedCount: st.approvedCount,
      startAt: r.start_at,
      endAt: r.end_at,
    };
  });
}

export async function getCampaignBySlugForViewer(params: {
  slug: string;
  userId?: string | null;
  role?: "creator" | "brand" | "admin" | null;
  inviteCode?: string | null;
}): Promise<CampaignDTO | null> {
  if (!isSupabaseConfigured()) return null;
  const admin = createAdminSupabase();
  if (!admin) return null;

  const { data: r } = await admin
    .from("campaigns")
    .select(
      `
      *,
      organizations(name),
      campaign_budgets(funded_pool_minor, accrued_minor, remaining_pool_minor)
    `
    )
    .eq("slug", params.slug)
    .maybeSingle();

  if (!r) return null;

  const isPubliclyVisible =
    r.visibility === "public" &&
    ["active", "budget_exhausted", "ended", "completed"].includes(r.status);

  if (!isPubliclyVisible) {
    let allowed = params.role === "admin";
    if (!allowed && params.inviteCode && r.invite_code && r.invite_code === params.inviteCode.trim().toUpperCase()) {
      allowed = true;
    }
    if (!allowed && params.userId) {
      const [{ data: orgMem }, { data: inv }] = await Promise.all([
        admin.from("org_members").select("id").eq("org_id", r.org_id).eq("user_id", params.userId).maybeSingle(),
        admin
          .from("campaign_invitations")
          .select("id")
          .eq("campaign_id", r.id)
          .eq("invited_user_id", params.userId)
          .in("status", ["pending", "accepted"])
          .maybeSingle(),
      ]);
      allowed = Boolean(orgMem || inv);
    }
    if (!allowed) return null;
  }

  const { data: subs } = await admin
    .from("content_submissions")
    .select("status, current_views, eligible_views")
    .eq("campaign_id", r.id);

  let totalViews = 0;
  let payableViews = 0;
  let approvedCount = 0;
  for (const s of subs ?? []) {
    totalViews += Number(s.current_views ?? 0);
    payableViews += Number(s.eligible_views ?? 0);
    if (["approved", "tracking", "completed"].includes(s.status)) approvedCount += 1;
  }

  const budget = Array.isArray(r.campaign_budgets) ? r.campaign_budgets[0] : r.campaign_budgets;
  const org = Array.isArray(r.organizations) ? r.organizations[0] : r.organizations;

  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    brandName: org?.name ?? "Verified Brand",
    description: r.description,
    coverUrl: r.cover_url,
    status: r.status,
    visibility: (r.visibility as "public" | "invite_only") ?? "public",
    inviteCode: null,
    rewardModel: r.reward_model,
    currency: r.currency,
    cpmMinor: Number(r.cpm_minor ?? 0),
    fixedRewardMinor: Number(r.fixed_reward_minor ?? 0),
    minViews: Number(r.min_views ?? 0),
    maxPerSubmissionMinor: Number(r.max_per_submission_minor ?? 0),
    maxPerCreatorMinor: Number(r.max_per_creator_minor ?? 0),
    minFollowers: Number(r.min_followers ?? 0),
    platforms: r.platforms ?? [],
    niches: r.niches ?? [],
    geoTiers: r.geo_tiers ?? [],
    languages: r.languages ?? [],
    rulesMarkdown: r.rules_markdown ?? "",
    requiredTags: r.required_tags ?? [],
    requireDraftApproval: Boolean(r.require_draft_approval),
    destinationUrl: r.destination_url ?? null,
    assetLinks: Array.isArray(r.asset_links) ? r.asset_links : [],
    fundedPoolMinor: Number(budget?.funded_pool_minor ?? 0),
    accruedMinor: Number(budget?.accrued_minor ?? 0),
    remainingPoolMinor: Number(budget?.remaining_pool_minor ?? 0),
    totalViews,
    payableViews,
    submissionsCount: (subs ?? []).length,
    approvedCount,
    startAt: r.start_at,
    endAt: r.end_at,
  };
}

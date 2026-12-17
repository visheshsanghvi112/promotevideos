export interface CampaignDTO {
  id: string;
  slug: string;
  title: string;
  brandName: string;
  description: string;
  coverUrl: string | null;
  status: "draft" | "pending_funding" | "pending_approval" | "active" | "paused" | "budget_exhausted" | "ended" | "completed" | "cancelled";
  rewardModel: "cpm" | "fixed" | "hybrid";
  currency: "INR" | "USD";
  cpmMinor: number;
  fixedRewardMinor: number;
  minViews: number;
  maxPerSubmissionMinor: number;
  maxPerCreatorMinor: number;
  minFollowers: number;
  platforms: ("youtube" | "instagram" | "tiktok" | "linkedin")[];
  niches: string[];
  geoTiers: string[];
  languages: string[];
  rulesMarkdown: string;
  requiredTags: string[];
  requireDraftApproval?: boolean;
  destinationUrl?: string | null;
  assetLinks?: { name: string; url: string }[];
  fundedPoolMinor: number;
  accruedMinor: number;
  remainingPoolMinor: number;
  totalViews: number;
  payableViews: number;
  submissionsCount: number;
  approvedCount: number;
  startAt: string;
  endAt: string;
}

export const DEMO_CAMPAIGNS: CampaignDTO[] = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    slug: "finflow-ai-launch-shorts",
    title: "FinFlow AI — Personal Finance Shorts",
    brandName: "FinFlow Technologies",
    description:
      "Create crisp 30–50 second vertical explainers showing how FinFlow categorizes UPI expenses automatically. High-retention hooks and clean captions perform best.",
    coverUrl: "/covers/fintech-shorts.jpg",
    status: "active",
    rewardModel: "cpm",
    currency: "INR",
    cpmMinor: 18000, // ₹180 per 1,000 views
    fixedRewardMinor: 0,
    minViews: 2000,
    maxPerSubmissionMinor: 1500000, // ₹15,000
    maxPerCreatorMinor: 4000000, // ₹40,000
    minFollowers: 1000,
    platforms: ["youtube", "instagram"],
    niches: ["Fintech", "Productivity", "Tech"],
    geoTiers: ["IN (Tier 1 & 2)"],
    languages: ["English", "Hindi"],
    rulesMarkdown:
      "- Keep clip between 25s and 55s (9:16 vertical, 1080p).\n- Mention @finflow.in in caption and pin the referral link comment.\n- Include #ad disclosure in caption.\n- No AI-cloned celebrity voices or misleading return guarantees.",
    requiredTags: ["@finflow.in", "#ad"],
    fundedPoolMinor: 25000000, // ₹2,50,000
    accruedMinor: 6420000, // ₹64,200
    remainingPoolMinor: 18580000, // ₹1,85,800
    totalViews: 412000,
    payableViews: 356666,
    submissionsCount: 38,
    approvedCount: 31,
    startAt: "2026-12-01T00:00:00Z",
    endAt: "2027-01-15T23:59:59Z",
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    slug: "devstack-b2b-linkedin-launch",
    title: "DevStack Cloud — B2B Engineering Launch",
    brandName: "DevStack Labs",
    description:
      "Share authentic architecture breakdowns, carousel comparisons, or founder walkthroughs highlighting DevStack's zero-config Postgres previews on LinkedIn.",
    coverUrl: "/covers/b2b-cloud.jpg",
    status: "active",
    rewardModel: "hybrid",
    currency: "INR",
    cpmMinor: 45000, // ₹450 CPM
    fixedRewardMinor: 250000, // ₹2,500 base per approved post
    minViews: 1000,
    maxPerSubmissionMinor: 2000000,
    maxPerCreatorMinor: 5000000,
    minFollowers: 2500,
    platforms: ["linkedin", "youtube"],
    niches: ["B2B SaaS", "Engineering", "Startups"],
    geoTiers: ["IN", "US", "EU"],
    languages: ["English"],
    rulesMarkdown:
      "- Original technical perspective or carousel (no copy-pasted press releases).\n- Tag @DevStack Labs and include campaign UTM link.\n- Fixed base unlocks upon brand approval; performance bonus accrues on verified views/impressions.",
    requiredTags: ["@DevStackLabs", "#sponsored"],
    fundedPoolMinor: 40000000, // ₹4,00,000
    accruedMinor: 11250000,
    remainingPoolMinor: 28750000,
    totalViews: 148000,
    payableViews: 132000,
    submissionsCount: 19,
    approvedCount: 16,
    startAt: "2026-12-05T00:00:00Z",
    endAt: "2027-01-20T23:59:59Z",
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    slug: "arena-clash-mobile-clips",
    title: "Arena Clash — Esports & Highlight Edits",
    brandName: "PixelForge Games",
    description:
      "Cut fast-paced gameplay highlights and meme reactions from the Arena Clash tournament pack. Raw 60fps gameplay assets provided after joining.",
    coverUrl: "/covers/creator-gear.jpg",
    status: "active",
    rewardModel: "cpm",
    currency: "INR",
    cpmMinor: 12000, // ₹120 CPM
    fixedRewardMinor: 0,
    minViews: 3000,
    maxPerSubmissionMinor: 1000000,
    maxPerCreatorMinor: 3000000,
    minFollowers: 500,
    platforms: ["youtube", "instagram", "tiktok"],
    niches: ["Gaming", "Memes", "Edits"],
    geoTiers: ["IN", "SEA", "Global"],
    languages: ["English", "Hindi"],
    rulesMarkdown:
      "- Use official tournament footage from the campaign drive.\n- Add Arena Clash end-card (1.5s) provided in brand pack.\n- Minimum 3,000 views required for payout eligibility.",
    requiredTags: ["#ArenaClash", "#ad"],
    fundedPoolMinor: 15000000, // ₹1,50,000
    accruedMinor: 12900000,
    remainingPoolMinor: 2100000, // Almost exhausted!
    totalViews: 1180000,
    payableViews: 1075000,
    submissionsCount: 94,
    approvedCount: 82,
    startAt: "2026-11-20T00:00:00Z",
    endAt: "2027-01-05T23:59:59Z",
  },
];

export const DEMO_CHART_SERIES = [
  { day: "Dec 11", views: 14200, earningsInr: 2556 },
  { day: "Dec 12", views: 21800, earningsInr: 3924 },
  { day: "Dec 13", views: 19400, earningsInr: 3492 },
  { day: "Dec 14", views: 36500, earningsInr: 6570 },
  { day: "Dec 15", views: 44100, earningsInr: 7938 },
  { day: "Dec 16", views: 52800, earningsInr: 9504 },
  { day: "Dec 17", views: 61400, earningsInr: 11052 },
];

export interface CampaignDTO {
  id: string;
  slug: string;
  title: string;
  brandName: string;
  description: string;
  coverUrl: string | null;
  status:
    | "draft"
    | "pending_funding"
    | "pending_approval"
    | "active"
    | "paused"
    | "budget_exhausted"
    | "ended"
    | "completed"
    | "cancelled";
  visibility?: "public" | "invite_only";
  inviteCode?: string | null;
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

import type { MetadataRoute } from "next";
import { listPublicCampaigns } from "@/lib/data-service";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/campaigns`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${baseUrl}/users`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${baseUrl}/leaderboard`, lastModified: now, changeFrequency: "daily", priority: 0.7 },
    { url: `${baseUrl}/faq`, lastModified: now, changeFrequency: "weekly", priority: 0.5 },
    { url: `${baseUrl}/terms`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/privacy`, lastModified: now, changeFrequency: "monthly", priority: 0.3 },
  ];

  const campaigns = await listPublicCampaigns().catch(() => []);
  const campaignRoutes: MetadataRoute.Sitemap = campaigns.map((c) => ({
    url: `${baseUrl}/campaigns/${c.slug}`,
    lastModified: new Date(c.startAt),
    changeFrequency: "hourly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...campaignRoutes];
}

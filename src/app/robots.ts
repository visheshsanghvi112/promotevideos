import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/campaigns", "/users", "/leaderboard", "/faq", "/terms", "/privacy"],
      disallow: ["/admin", "/api/", "/brand/", "/wallet", "/settings", "/onboarding", "/my-campaigns", "/support"],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}

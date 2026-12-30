import type { MetadataRoute } from "next";

/**
 * Allow crawlers to see the public opportunity workspace's noindex rule.
 * Only stable editorial URLs belong in the sitemap. Authorization remains
 * the responsibility of the underlying product endpoints.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/",
        "/opportunities",
        "/solutions",
        "/guides",
        "/tools",
        // Public legal documents are linked from the landing footer and must be
        // indexable, like the other public surfaces.
        "/privacy",
        "/terms",
        "/refund",
        // Static brand/marketing assets must stay crawlable. "/landing" as a
        // Disallow would prefix-match these paths and hide the logo + OG image.
        "/landing/assets/",
        "/brand/",
        "/favicon.ico",
      ],
      disallow: [
        "/api/",
        "/dashboard",
        "/projects",
        "/artwork",
        "/settings",
        "/billing",
        "/onboarding",
        "/sign/",
        "/proposal-templates",
        "/feedback",
        "/free-trial",
        "/login",
        "/auth/",
      ],
    },
    sitemap: "https://signflow.cn/sitemap.xml",
  };
}

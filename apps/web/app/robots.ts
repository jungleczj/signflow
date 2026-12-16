import type { MetadataRoute } from "next";

/**
 * SignFlow is a SaaS application: only the marketing landing page and the
 * public opportunity entry point are meant for search engines. Everything
 * behind authentication and the whole API surface must stay out of the crawl
 * budget so Google indexes the public, stable surfaces instead of private,
 * per-tenant state.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/",
        "/opportunities",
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
        "/sign",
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

import type { MetadataRoute } from "next";

const SITE_URL = "https://signflow.cn";

/**
 * Only public, indexable surfaces belong in the sitemap. Authenticated product
 * screens and API routes are intentionally omitted (see robots.ts).
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_URL}/opportunities`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];
}

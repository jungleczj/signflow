import type { MetadataRoute } from "next";
import { origin, publicPaths } from "./(marketing)/catalog";

// Omit lastModified until a document has a verifiable revision date.
// /opportunities is a browsable workspace with noindex, not a landing page.
export default function sitemap(): MetadataRoute.Sitemap {
  return [...publicPaths, "/privacy", "/terms", "/refund"].map((path) => ({
    url: path === "/" ? origin : origin + path,
    ...(path === "/" ? { priority: 1 } : {}),
  }));
}

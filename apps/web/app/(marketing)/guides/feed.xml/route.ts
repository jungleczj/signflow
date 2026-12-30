import { collections, origin } from "../../catalog";

export const dynamic = "force-static";

const escapeText = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function GET() {
  const { entries, title, description } = collections.guides;
  const base = origin + "/guides";
  const items = entries.map((guide) => {
    const url = base + "/" + guide.slug;
    return `<item>
      <title>${escapeText(guide.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <description>${escapeText(guide.description)}</description>
    </item>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>SignFlow — ${escapeText(title)}</title>
    <link>${base}</link>
    <description>${escapeText(description)}</description>
    <language>en-US</language>
    <atom:link href="${base}/feed.xml" rel="self" type="application/rss+xml" />
    ${items.join("\n    ")}
  </channel>
</rss>`;
  return new Response(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}

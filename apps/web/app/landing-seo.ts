/**
 * Pure SEO head injection for the byte-frozen landing artifact. Kept free of
 * server-only imports so the transformation can be unit-tested directly; the
 * route handler composes it into the served HTML (see app/route.ts).
 */

export const SEO_HEAD_TOKEN = "data-signflow-seo";
const SITE_ORIGIN = "https://signflow.cn";
const SEO_DESCRIPTION =
  "SignFlow finds local signage opportunities and turns site surveys into mockups, pricing, and signed proposals.";
const SEO_TITLE = "SignFlow — Find and win more signage deals.";
const SOCIAL_IMAGE = `${SITE_ORIGIN}/landing/assets/storefront-after.png`;
// The frozen artifact references this as a relative `assets/` URL; route.ts
// rewrites it to `/landing/assets/` at serve time. Use the same absolute URL
// here so Google fetches exactly the resource the page actually loads.
export const LOGO_URL = `${SITE_ORIGIN}/landing/assets/signflow-mark.svg?v=20260908-a06-compact-transparent`;

const JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_ORIGIN}/#organization`,
      name: "SignFlow",
      url: SITE_ORIGIN,
      logo: {
        "@type": "ImageObject",
        "@id": `${SITE_ORIGIN}/#logo`,
        url: LOGO_URL,
        contentUrl: LOGO_URL,
        caption: "SignFlow logo",
      },
      image: { "@id": `${SITE_ORIGIN}/#logo` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_ORIGIN}/#software`,
      name: "SignFlow",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description: SEO_DESCRIPTION,
      url: SITE_ORIGIN,
      publisher: { "@id": `${SITE_ORIGIN}/#organization` },
      image: { "@id": `${SITE_ORIGIN}/#logo` },
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        description: "Free trial available",
      },
    },
  ],
});

export function injectSeoHead(html: string): string {
  if (html.includes(SEO_HEAD_TOKEN)) return html;

  const seoHead = [
    `    <!-- ${SEO_HEAD_TOKEN} -->`,
    `    <link rel="canonical" href="${SITE_ORIGIN}/" />`,
    `    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />`,
    `    <meta name="theme-color" content="#c9ddf2" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:site_name" content="SignFlow" />`,
    `    <meta property="og:title" content="${SEO_TITLE}" />`,
    `    <meta property="og:description" content="${SEO_DESCRIPTION}" />`,
    `    <meta property="og:url" content="${SITE_ORIGIN}/" />`,
    `    <meta property="og:image" content="${SOCIAL_IMAGE}" />`,
    `    <meta property="og:image:alt" content="SignFlow storefront signage before and after" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${SEO_TITLE}" />`,
    `    <meta name="twitter:description" content="${SEO_DESCRIPTION}" />`,
    `    <meta name="twitter:image" content="${SOCIAL_IMAGE}" />`,
    // Declare the brand logo explicitly as an image resource so crawlers that
    // do not fully parse JSON-LD still discover it. Organization.logo in the
    // graph below is the canonical, Google-recommended signal.
    `    <link rel="image_src" href="${LOGO_URL}" />`,
    `    <script type="application/ld+json">${JSON_LD}</script>`,
  ].join("\n");

  return html.replace("  </head>", `${seoHead}\n  </head>`);
}

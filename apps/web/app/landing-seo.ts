/**
 * Pure SEO head injection for the byte-frozen landing artifact. Kept free of
 * server-only imports so the transformation can be unit-tested directly; the
 * route handler composes it into the served HTML (see app/route.ts).
 */

export const SEO_HEAD_TOKEN = "data-signflow-seo";
const SITE_ORIGIN = "https://signflow.cn";
const SEO_DESCRIPTION =
  "SignFlow finds local signage opportunities and turns site surveys into mockups, pricing, and signed proposals.";
const SEO_TITLE =
  "SignFlow | Sign Shop Software for Leads, Surveys & Proposals";
const SOCIAL_IMAGE = `${SITE_ORIGIN}/landing/assets/signflow-day.webp`;
// The frozen artifact references this as a relative `assets/` URL; route.ts
// rewrites it to `/landing/assets/` at serve time. Use the same absolute URL
// here so Google fetches exactly the resource the page actually loads.
export const LOGO_URL = `${SITE_ORIGIN}/landing/assets/signflow-mark.svg?v=20260908-a06-compact-transparent`;

const JSON_LD = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${SITE_ORIGIN}/#website`,
      name: "SignFlow",
      url: `${SITE_ORIGIN}/`,
      publisher: { "@id": `${SITE_ORIGIN}/#organization` },
    },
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
    },
  ],
});

// Keep the card's original demo link. Its heading is an independent article
// link, so opening a guide never changes what the demo action does.
function addResourceLinks(html: string) {
  const guides: Record<string, string> = {
    discover: "permit-signals",
    survey: "storefront-survey",
    proposals: "present-sign-mockups",
  };
  return html
    .replace(
      /<a class="resource-card" href="#(discover|survey|proposals)"\s*>([\s\S]*?)<b>([^<]+)<\/b><\/a\s*>/g,
      (_, demo: string, body: string, action: string) =>
        `<article class="resource-card">${body.replace("<h3>", `<h3><a href="/guides/${guides[demo]}">`).replace("</h3>", "</a></h3>")}<b><a href="#${demo}">${action}</a></b></article>`,
    )
    .replace(
      "<strong>Solutions</strong>",
      '<strong><a href="/solutions">Solutions</a></strong>',
    )
    .replace(
      "<strong>Product</strong>",
      '<strong>Product</strong><a href="/guides">All guides</a><a href="/tools">Free tools</a>',
    )
    .replace(
      "<strong>Company</strong>",
      '<strong>Company</strong><a href="/privacy#cookie-settings">Cookie settings</a>',
    );
}

export function injectSeoHead(
  html: string,
  verification = process.env.GOOGLE_SITE_VERIFICATION,
): string {
  if (html.includes(SEO_HEAD_TOKEN) || !html.includes("  </head>")) return html;

  const seoHead = [
    `    <!-- ${SEO_HEAD_TOKEN} -->`,
    ...(verification && /^[a-zA-Z0-9_-]{1,256}$/.test(verification)
      ? [
          `    <meta name="google-site-verification" content="${verification}" />`,
        ]
      : []),
    '    <link rel="alternate" type="application/rss+xml" title="SignFlow field guides" href="https://signflow.cn/guides/feed.xml" />',
    '    <link rel="preload" href="/fonts/instrument-serif/InstrumentSerif-Regular.ttf" as="font" type="font/ttf" crossorigin />',
    '    <style>.resource-card h3 a:after{position:absolute;content:"";inset:0}.resource-card h3 a:hover{text-decoration:underline;text-underline-offset:.12em}.resource-card h3 a:focus-visible{outline:2px solid currentColor;outline-offset:-1px}.resource-card b a{position:relative;display:block}.footer-col strong a{color:inherit;padding:0}</style>',
    `    <link rel="canonical" href="${SITE_ORIGIN}/" />`,
    `    <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large" />`,
    `    <meta name="theme-color" content="#c9ddf2" />`,
    `    <meta property="og:type" content="website" />`,
    `    <meta property="og:site_name" content="SignFlow" />`,
    `    <meta property="og:title" content="${SEO_TITLE}" />`,
    `    <meta property="og:description" content="${SEO_DESCRIPTION}" />`,
    `    <meta property="og:url" content="${SITE_ORIGIN}/" />`,
    `    <meta property="og:image" content="${SOCIAL_IMAGE}" />`,
    `    <meta property="og:image:alt" content="SignFlow lettering on a sunlit stone storefront" />`,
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

  return addResourceLinks(html)
    .replace(
      "<title>SignFlow — Find and win more signage deals.</title>",
      `<title>${SEO_TITLE}</title>`,
    )
    .replace(
      '<img src="/landing/assets/bronze-sample.webp"',
      '<img loading="lazy" decoding="async" src="/landing/assets/bronze-sample.webp"',
    )
    .replace("  </head>", `${seoHead}\n  </head>`);
}

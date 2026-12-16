/**
 * Pure serve-time injection of the three legal document links into the
 * byte-frozen landing artifact. Kept free of server-only imports so the
 * transformation can be unit-tested directly; the route handler composes it
 * into the served HTML (see app/route.ts).
 *
 * The accepted artifact ships "Privacy Policy · Terms of Use" as inert text in
 * the footer. We turn that text into real links and add "Refund Policy" without
 * editing the artifact, so the frozen source stays byte-identical.
 */

export const LEGAL_LINKS_TOKEN = "data-signflow-legal-links";

const FOOTER_LEGAL_TEXT = "Privacy Policy &nbsp; · &nbsp; Terms of Use";

const FOOTER_LEGAL_LINKS =
  '<a href="/privacy">Privacy Policy</a> &nbsp; · &nbsp; ' +
  '<a href="/terms">Terms of Use</a> &nbsp; · &nbsp; ' +
  '<a href="/refund">Refund Policy</a>';

const LEGAL_LINK_STYLES = [
  `    <style ${LEGAL_LINKS_TOKEN}>`,
  "      .footer-bottom a { color: inherit; text-decoration: none; }",
  "      .footer-bottom a:hover { color: #ffffff; text-decoration: underline; }",
  "      .footer-bottom a:focus-visible {",
  "        outline: 2px solid #c9ddf2;",
  "        outline-offset: 3px;",
  "        border-radius: 3px;",
  "      }",
  "    </style>",
].join("\n");

export function injectLegalLinks(html: string): string {
  if (html.includes(LEGAL_LINKS_TOKEN)) return html;

  const withLinks = html.replace(FOOTER_LEGAL_TEXT, FOOTER_LEGAL_LINKS);
  // If the frozen artifact ever changes its footer, leave it untouched rather
  // than guessing where to insert navigation.
  if (withLinks === html) return html;

  return withLinks.replace("</head>", `${LEGAL_LINK_STYLES}\n  </head>`);
}

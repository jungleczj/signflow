import React from "react";

// Only this public, format-checked value is interpolated into the frozen HTML.
function measurementId() {
  const value = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "";
  return /^G-[A-Z0-9]{6,20}$/.test(value) ? value : "";
}

const style = "/seo/consent.css";
const script = "/seo/analytics.js";

export function MarketingConsent() {
  return (
    <>
      <link rel="stylesheet" href={style} />
      <script async src={script} data-measurement-id={measurementId()} />
    </>
  );
}

export function injectConsent(html: string): string {
  if (html.includes(`src="${script}"`)) return html;
  return html.replace(
    "</head>",
    `<link rel="stylesheet" href="${style}">\n<script defer src="${script}" data-measurement-id="${measurementId()}"></script>\n</head>`,
  );
}

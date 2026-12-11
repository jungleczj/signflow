import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  ApplicationShell,
  shouldGatePaidNav,
  type ApplicationSection,
} from "./application-shell";

describe("paid navigation soft gate", () => {
  it("gates a signed-in member without an active subscription", () => {
    expect(shouldGatePaidNav(true, false, false)).toBe(true);
  });

  it("never gates a subscribed member", () => {
    expect(shouldGatePaidNav(true, false, true)).toBe(false);
  });

  it("never gates while entitlements are still loading", () => {
    expect(shouldGatePaidNav(true, true, false)).toBe(false);
  });

  it("never gates public visitors, even though they have no subscription", () => {
    expect(shouldGatePaidNav(false, false, false)).toBe(false);
  });
});

const entries: readonly [ApplicationSection, string, string][] = [
  ["dashboard", "Home", "/dashboard"],
  ["opportunities", "Opportunities", "/opportunities"],
  ["projects", "Projects", "/projects"],
  ["artwork", "Artwork", "/artwork"],
  ["templates", "Templates", "/proposal-templates"],
  ["settings", "Settings", "/settings"],
];

function sidebarFor(
  active: ApplicationSection,
  variant: "default" | "project-reference",
) {
  Object.assign(globalThis, { React });
  const html = renderToStaticMarkup(
    <ApplicationShell
      active={active}
      organizationName="SignFlow"
      organizationRole="member"
      breadcrumb={["Home"]}
      access="MEMBER"
      accountIdentity={{ name: "Member", email: "member@example.com" }}
      signInNext="/dashboard"
      variant={variant}
    >
      <main />
    </ApplicationShell>,
  );
  return html.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
}

describe("shared sidebar navigation routes", () => {
  for (const variant of ["default", "project-reference"] as const) {
    for (const [active] of entries) {
      it(`${variant} highlights only ${active} and links every destination`, () => {
        const sidebar = sidebarFor(active, variant);
        const anchors = [...sidebar.matchAll(/<a\b[^>]*>.*?<\/a>/g)].map(
          ([html]) => html,
        );
        const selected = anchors.filter((anchor) =>
          anchor.includes('aria-current="page"'),
        );
        expect(selected).toHaveLength(1);
        for (const [section, label, href] of entries) {
          const anchor = anchors.find((candidate) =>
            candidate.includes(`href="${href}"`),
          );
          expect(anchor, `${label} href`).toBeDefined();
          expect(anchor).toContain(label);
          expect(anchor?.includes('aria-current="page"')).toBe(
            section === active,
          );
        }
        expect(sidebar).toContain('href="mailto:support@signflow.app"');
        expect(sidebar).toContain("Help &amp; support");
      });
    }
  }
});

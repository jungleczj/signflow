import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { SettingsPanel } from "./settings-panel";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("puts every Settings section in the same top tab navigation", () => {
  const html = renderToStaticMarkup(
    React.createElement(SettingsPanel, { activeTab: "survey", member: false }),
  );
  const tabs =
    html.match(
      /<nav[^>]+aria-label="Settings sections"[^>]*>(.*?)<\/nav>/s,
    )?.[1] ?? "";
  expect(tabs).toContain("Organization");
  expect(tabs).toContain("Preferences");
  expect(tabs).toContain("Survey");
  expect(tabs).toContain("Sign Codes");
  expect(tabs).toContain("Diagrams");
  expect(tabs).toContain("Pricing");
  expect(tabs).toContain("Billing");
  expect(tabs).toContain("Account");
  expect(tabs).toContain('aria-current="page" href="/settings?tab=survey"');
  expect(html.indexOf('aria-label="Settings sections"')).toBeLessThan(
    html.indexOf('class="settings-surface"'),
  );
  expect(html).not.toContain('class="settings-nav"');
});

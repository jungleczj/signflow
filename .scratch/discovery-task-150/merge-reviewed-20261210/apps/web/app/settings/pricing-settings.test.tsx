import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import {
  PricingSettings,
  PRICING_DEFAULT_VALUES,
  validatePricingValues,
} from "./pricing-settings";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("renders the approved pricing screen without claiming unconnected save success", () => {
  const html = renderToStaticMarkup(
    React.createElement(PricingSettings, {
      settingsTabs: [{ label: "Pricing", href: "/settings?tab=pricing" }],
    }),
  );
  expect(html).toContain("Pricing settings");
  expect(html).toContain("Configuration preview");
  expect(html).toContain('value="26"');
  expect(html).toContain("Advanced material costs");
  expect(html).toContain("Advanced labor hours");
  expect(html).toMatch(/<button[^>]+disabled=""[^>]*>[^]*Save changes/);
  expect(html).not.toContain("Saved successfully");
});

it("rejects blank, negative, fractional counts and money precision beyond cents", () => {
  expect(validatePricingValues(PRICING_DEFAULT_VALUES)).toEqual({});
  expect(
    validatePricingValues({
      ...PRICING_DEFAULT_VALUES,
      baseRate: "-1",
      electrical: "0.001",
      modulesPerLetter: "2.5",
      productionHours: "",
    }),
  ).toMatchObject({
    baseRate: expect.any(String),
    electrical: expect.any(String),
    modulesPerLetter: expect.any(String),
    productionHours: expect.any(String),
  });
});

it("keeps the server-provided values and revision visible when saving is connected", () => {
  const html = renderToStaticMarkup(
    React.createElement(PricingSettings, {
      settingsTabs: [],
      initialValues: { ...PRICING_DEFAULT_VALUES, baseRate: "31.75" },
      initialVersion: 7,
      onSave: async () => ({ values: PRICING_DEFAULT_VALUES, version: 8 }),
    }),
  );
  expect(html).toContain('value="31.75"');
  expect(html).toContain("Version 7");
  expect(html).not.toContain("Configuration preview");
});

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { LocalSignCodesCard } from "./local-sign-codes-card";

(globalThis as typeof globalThis & { React: typeof React }).React = React;
const location = {
  id: "1",
  state: "CA",
  city: "Fontana",
  address: "123 Example Street",
  country: "US",
};

it("shows three concise Fontana values with conditions and folds the full rules and sources by default", () => {
  const html = renderToStaticMarkup(
    React.createElement(LocalSignCodesCard, {
      location,
      signType: "Channel Shape (Beta)",
      loading: false,
      error: null,
      onRefresh() {},
    }),
  );
  const detailsAt = html.indexOf("<details");
  const primary = html.slice(0, detailsAt);
  expect(primary).toContain(
    "Commercial wall signs · Confirm zone / sign program",
  );
  expect(primary).toContain("1 sq ft / frontage ft");
  expect(primary).toContain("$105 + $71");
  expect(primary).toContain("At/below eave line");
  expect(primary).toContain("Extra fees apply");
  expect(primary).toContain("Letter-height rules apply");
  expect(primary).not.toContain("Multi-tenant commercial");
  expect(primary).not.toContain("Reference reviewed");
  expect(html).toMatch(
    /<details[^>]*><summary[^>]*>Rules &amp; official sources<\/summary>/,
  );
  expect(html).not.toMatch(/<details[^>]*\sopen(?:[\s=>])/);
  expect(html.slice(detailsAt)).toContain("Multi-tenant commercial");
  expect(html.slice(detailsAt)).toContain("Reference reviewed 2026-11-22");
  expect(html.slice(detailsAt)).toContain("Official sign code sources");
});

it("does not display previous city values while refreshing, in error, or when location is missing", () => {
  for (const status of [
    { loading: true, error: null },
    { loading: false, error: "Could not refresh the project location." },
  ]) {
    const html = renderToStaticMarkup(
      React.createElement(LocalSignCodesCard, {
        location,
        signType: "Channel Shape (Beta)",
        ...status,
        onRefresh() {},
      }),
    );
    expect(html).not.toContain("$105");
    expect(html).not.toContain("1 sq ft / frontage ft");
  }
  const missing = renderToStaticMarkup(
    React.createElement(LocalSignCodesCard, {
      location: null,
      loading: false,
      error: null,
      onRefresh() {},
    }),
  );
  expect(missing).toContain("Location required");
  expect(missing).not.toContain("$105");
});

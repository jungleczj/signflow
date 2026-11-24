import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { resolveLocalSignCodes } from "../../../../../src/lib/sign-codes";
import { LocalSignCodesCardView } from "./local-sign-codes-card";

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
    React.createElement(LocalSignCodesCardView, {
      codes: resolveLocalSignCodes({
        ...location,
        signType: "Channel Shape (Beta)",
      }),
      availability: "PUBLISHED",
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
      React.createElement(LocalSignCodesCardView, {
        codes: resolveLocalSignCodes({
          ...location,
          signType: "Channel Shape (Beta)",
        }),
        availability: "PUBLISHED",
        ...status,
        onRefresh() {},
      }),
    );
    expect(html).not.toContain("$105");
    expect(html).not.toContain("1 sq ft / frontage ft");
  }
  const missing = renderToStaticMarkup(
    React.createElement(LocalSignCodesCardView, {
      codes: null,
      availability: "SIGN_LOCATION_REQUIRED",
      loading: false,
      error: null,
      onRefresh() {},
    }),
  );
  expect(missing).toContain("Sign location required");
  expect(missing).not.toContain("$105");
});

it("labels a curated fallback when the reviewed archive RPC is not installed", () => {
  const html = renderToStaticMarkup(
    React.createElement(LocalSignCodesCardView, {
      codes: resolveLocalSignCodes({
        ...location,
        signType: "Channel Letters",
      }),
      availability: "CURATED_REFERENCE_FALLBACK",
      loading: false,
      error: null,
      onRefresh() {},
    }),
  );
  expect(html).toContain(
    "Dated reference shown until reviewed rules are archived.",
  );
  expect(html).toContain("1 sq ft / frontage ft");
});

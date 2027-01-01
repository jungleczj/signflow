import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CabinetPreview } from "./cabinet-preview";

it("shows an internally illuminated cabinet with a separate opening and section", () => {
  const html = renderToStaticMarkup(
    <CabinetPreview storageKey="test" artworkUrl="/logo.png" />,
  );
  expect(html).toContain("70 × 22 in");
  expect(html).toContain('data-cabinet-view="section"');
  expect(html).toContain('href="/logo.png"');
  expect(html).toContain("Internal LED");
  expect(html).not.toContain("Halo");
  expect(html).toContain("Visual only");
});

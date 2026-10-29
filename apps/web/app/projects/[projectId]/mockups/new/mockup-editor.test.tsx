import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import {
  MockupNightViewCard,
  MockupCompositionPanel,
  MockupEditor,
  gridLabel,
} from "./mockup-editor";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("provides a direct back link from New Mockup to its Project", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupEditor, {
      projectId: "41",
      signId: "7",
      access: "MEMBER",
      accountIdentity: null,
    }),
  );

  expect(html).toContain('href="/projects/41?stage=mockups"');
  expect(html).toContain("← Back to Project");
});

it("keeps the grid badge fixed regardless of the selected display unit", () => {
  expect(gridLabel(true)).toBe("1ft grid");
  expect(gridLabel(false)).toBe("VISUAL_ONLY · No scale");
});

it("renders the Stitch composition structure without inventing artwork", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupCompositionPanel, {
      signName: "Sign 5",
      artworks: [],
    }),
  );

  expect(html).toContain("Composition");
  expect(html).toContain("Artwork");
  expect(html).toContain("Add artwork or text to start building your sign");
  expect(html).toContain("Upload Artwork");
  expect(html).toContain("From Library");
  expect(html).toContain("Add Text");
  expect(html).toContain("Text Lines");
  expect(html).not.toContain("Night View");
  expect(html).not.toContain("Generate Mockup");
  expect(html).not.toContain("xfinity");
  expect(html).not.toContain("Channel Letters");
});

it("renders Night View as its own card outside Composition", () => {
  const html = renderToStaticMarkup(React.createElement(MockupNightViewCard));

  expect(html).toContain('aria-label="Night View"');
  expect(html).toContain("Also generate an illuminated night version");
});

it("renders saved artwork and fabrication sections from project data", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupCompositionPanel, {
      signName: "Sign 5",
      artworks: [
        {
          id: "artwork-1",
          hash: "a".repeat(64),
          contentType: "image/png",
          widthPixels: 320,
          heightPixels: 180,
          createdAt: "2026-10-27T00:00:00.000Z",
          assetUrl: "/api/projects/11/assets/aaaaaaaa",
        },
      ],
    }),
  );

  expect(html).toContain("Fabrication");
  expect(html).toContain("Lighting not set");
  expect(html).toContain("320 × 180 px");
  expect(html).not.toContain("xfinity");
});

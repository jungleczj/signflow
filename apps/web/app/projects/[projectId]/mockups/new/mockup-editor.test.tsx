import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import {
  MockupNightViewCard,
  MockupDayNightToggle,
  MockupGenerateActions,
  MockupPlacementToggle,
  MockupCompositionPanel,
  MockupEditor,
  gridLabel,
  savedMockupImageUrl,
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
      projectId: "11",
      signId: "7",
      photoVersionId: "21",
      signName: "Sign 5",
      artworks: [],
      busy: false,
      uploadError: null,
      onUpload: async () => null,
    }),
  );

  expect(html).toContain("Composition");
  expect(html).toContain("Artwork");
  expect(html).toContain("Add artwork or text to start building your sign");
  expect(html).toContain("Upload Artwork");
  expect(html).toContain('type="file"');
  expect(html).toContain('accept="image/png,image/jpeg,image/svg+xml"');
  expect(html).not.toContain('type="file" disabled=""');
  expect(html).toContain("From Library");
  expect(html).toContain("Add Text");
  expect(html).toContain("Text Lines");
  expect(html).not.toContain("Night View");
  expect(html).not.toContain("Generate Mockup");
  expect(html).not.toContain("xfinity");
  expect(html).not.toContain("Channel Letters");
});

it("does not label artwork upload as active while a mockup is generating", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupCompositionPanel, {
      projectId: "11",
      signId: "7",
      photoVersionId: "21",
      signName: "Sign 5",
      artworks: [],
      busy: true,
      uploading: false,
      uploadError: null,
      onUpload: async () => null,
    }),
  );

  expect(html).toContain("Upload Artwork");
  expect(html).not.toContain("Uploading…");
  expect(html).toMatch(/type="file"[^>]*disabled=""/);
});

it("shows Uploading only for an artwork upload", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupCompositionPanel, {
      projectId: "11",
      signId: "7",
      photoVersionId: "21",
      signName: "Sign 5",
      artworks: [],
      busy: true,
      uploading: true,
      uploadError: null,
      onUpload: async () => null,
    }),
  );

  expect(html).toContain("Uploading…");
});

it("renders Night View as its own card outside Composition", () => {
  const html = renderToStaticMarkup(React.createElement(MockupNightViewCard));

  expect(html).toContain('aria-label="Night View"');
  expect(html).toContain("Also generate an illuminated night version");
});

it("uses the saved NIGHT image when selected and falls back to the saved DAY image", () => {
  const job = {
    id: "31",
    status: "SUCCEEDED" as const,
    cleanupVersionId: "14",
    dayUrl: "/saved/day.png",
    nightUrl: "/saved/night.png",
    errorCode: null,
  };

  expect(savedMockupImageUrl(job, "14", true)).toBe("/saved/night.png");
  expect(savedMockupImageUrl(job, "14", false)).toBe("/saved/day.png");
  expect(savedMockupImageUrl({ ...job, nightUrl: null }, "14", true)).toBe(
    "/saved/day.png",
  );
  expect(savedMockupImageUrl(job, "13", true)).toBeNull();

  const card = renderToStaticMarkup(
    React.createElement(MockupNightViewCard, {
      projectId: "11",
      nightView: true,
      onNightViewChange: () => {},
    }),
  );
  expect(card).toContain('aria-checked="true"');
});

it("provides a Day/Night preview switch and disables Night without a saved night image", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupDayNightToggle, {
      mode: "DAY",
      nightAvailable: false,
      onChange: () => {},
    }),
  );

  expect(html).toContain('role="group" aria-label="Mockup preview mode"');
  expect(html).toMatch(/aria-pressed="true"[^>]*>Day<\/button>/);
  expect(html).toMatch(/aria-pressed="false" disabled="">Night<\/button>/);
});

it("provides an enabled, accessible toggle for editing a saved 3D sign placement", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupPlacementToggle, {
      editing: true,
      disabled: false,
      onChange: () => {},
    }),
  );

  expect(html).toContain('aria-pressed="true"');
  expect(html).toContain('aria-label="Finish adjusting 3D sign"');
  expect(html).toContain("Done");

  const disabled = renderToStaticMarkup(
    React.createElement(MockupPlacementToggle, {
      editing: false,
      disabled: true,
      onChange: () => {},
    }),
  );
  expect(disabled).toContain('disabled=""');
});

it("labels the existing generation action as an update when a saved render exists", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupGenerateActions, {
      onGenerate: () => {},
      busy: false,
      hasSavedMockup: true,
      error: null,
    }),
  );

  expect(html).toContain("Update Mockup");
  expect(html).not.toContain("Save");
});

it("renders saved artwork and fabrication sections from project data", () => {
  const html = renderToStaticMarkup(
    React.createElement(MockupCompositionPanel, {
      projectId: "11",
      signId: "7",
      photoVersionId: "21",
      signName: "Sign 5",
      busy: false,
      uploadError: null,
      onUpload: async () => null,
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
  expect(html).toContain('aria-label="LED fabrication"');
  expect(html).toContain('aria-label="Return color"');
  expect(html).toContain('type="color" value="#000000"');
  expect(html).toContain('type="color"');
  expect(html).toContain("320 × 180 px");
  expect(html).not.toContain("xfinity");
});

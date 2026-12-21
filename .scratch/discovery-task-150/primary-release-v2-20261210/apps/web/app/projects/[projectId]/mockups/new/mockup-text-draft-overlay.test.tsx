import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { createTextLine, type TextLine } from "../../mockup-text-lines-model";
import { textDraftOverlayIds } from "../../mockup-text-preview";
import { CleanupPhotoCanvas } from "./cleanup-controls-session";
import { CleanupComparison } from "./cleanup-controls";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const rendered: TextLine = {
  ...createTextLine("rendered"),
  text: "OAK",
  signType: "Channel Letters",
};

it("shows a new line alongside a generated image without repeating its unchanged text", () => {
  const added = { ...rendered, id: "added", text: "COFFEE" };
  const blank = { ...rendered, id: "blank", text: "  " };
  expect(textDraftOverlayIds([rendered, added, blank], [rendered])).toEqual([
    "text-line:added",
  ]);
  expect(textDraftOverlayIds([added])).toEqual(["text-line:added"]);
});

it.each([
  { text: "PINE" },
  { fontFamily: "Anton" },
  { fontWeight: 700 },
  { outline: 2 },
  { spacing: 0.05 },
  { faceColor: "#123456" },
  { lighting: "Non-illuminated" },
  { material: "Aluminum" },
])(
  "shows a changed line until its new settings have been generated: %j",
  (change) => {
    const edited = { ...rendered, ...change };
    expect(textDraftOverlayIds([edited], [rendered])).toEqual([
      "text-line:rendered",
    ]);
    expect(textDraftOverlayIds([edited], [edited])).toEqual([]);
  },
);

it("compares the known line fields without duplicating normalized saved colors", () => {
  const frozen = {
    ...rendered,
    faceColor: "#f4f0e6",
    pathHash: "a".repeat(64),
  };
  expect(textDraftOverlayIds([rendered], [frozen])).toEqual([]);
});

const artworks = [
  { id: "13", assetUrl: "/logo.svg", widthPixels: 80, heightPixels: 40 },
  {
    id: "text-line:added",
    assetUrl: "/draft.png",
    widthPixels: 300,
    heightPixels: 80,
  },
];

it("keeps the saved 3D bitmap and exposes only its allowed draft overlays", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupPhotoCanvas, {
      projectId: "42",
      signId: "8",
      photoVersionId: "72",
      assetUrl: "/photo.png",
      initialCleanupKnown: true,
      generatedAfterUrl: "/saved-3d.png",
      afterArtworks: artworks,
      generatedOverlayArtworkIds: ["text-line:added"],
      width: 400,
      height: 300,
      signName: "Storefront",
      onImageLoad() {},
      onCommitted() {},
      statusTarget: null,
      adapter: {
        load: async () => {
          throw new Error("No network in render check");
        },
        submit: async () => {
          throw new Error("No mutation in render check");
        },
      },
    }),
  );
  expect(html).toContain('src="/saved-3d.png"');
  expect(html).toContain('src="/draft.png"');
  expect(html).not.toContain('src="/logo.svg"');
});

it("keeps the draft's original multi-card position while hiding baked Artwork", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupComparison, {
      beforeUrl: "/photo.png",
      afterUrl: "/saved-3d.png",
      afterArtworks: artworks,
      visibleArtworkIds: ["text-line:added"],
      position: 0,
      onPositionChange() {},
    }),
  );
  expect(html).toContain('data-artwork-id="text-line:added"');
  expect(html).toContain("left:75%");
  expect(html).toContain("width:31%");
  expect(html).not.toContain('data-artwork-id="13"');
});

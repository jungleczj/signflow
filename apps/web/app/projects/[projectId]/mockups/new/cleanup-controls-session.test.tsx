import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CleanupPhotoCanvas } from "./cleanup-controls-session";
import { CleanupComparison } from "./cleanup-controls";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("does not flash the Survey photo before Cleanup state is known", () => {
  let submitted = false;
  const html = renderToStaticMarkup(
    React.createElement(CleanupPhotoCanvas, {
      projectId: "41",
      signId: "7",
      photoVersionId: "91",
      assetUrl: "/survey.png",
      width: 600,
      height: 400,
      signName: "Current sign",
      onImageLoad: () => {},
      onCommitted: () => {},
      statusTarget: null,
      adapter: {
        load: async () => {
          throw new Error("not available");
        },
        submit: async () => {
          submitted = true;
          throw new Error("unexpected mutation");
        },
      },
    }),
  );
  expect(html).not.toContain('src="/survey.png"');
  expect(html).toContain('aria-label="Cleanup image loading"');
  expect(html).toContain("Loading latest image…");
  expect(html).not.toContain("sessionStatus");
  expect(submitted).toBe(false);
});

it("bootstraps the saved after image while retaining the original comparison layer", () => {
  let submitted = false;
  const html = renderToStaticMarkup(
    React.createElement(CleanupPhotoCanvas, {
      projectId: "41",
      signId: "7",
      photoVersionId: "91",
      assetUrl: "/survey.png",
      initialCleanupKnown: true,
      initialCleanupAssetUrl: "/cleaned.png",
      width: null,
      height: null,
      signName: "Current sign",
      onImageLoad: () => {},
      onCommitted: () => {},
      statusTarget: null,
      adapter: {
        load: async () => {
          throw new Error("not available");
        },
        submit: async () => {
          submitted = true;
          throw new Error("unexpected mutation");
        },
      },
    }),
  );
  expect(html).toContain('src="/cleaned.png"');
  expect(html).toContain('src="/survey.png"');
  expect(html).toContain('loading="eager"');
  expect(html).toContain('fetchPriority="low"');
  expect(html).toContain('aria-valuenow="0"');
  expect(html).toContain("inset(0 100% 0 0)");
  expect(html).toContain('aria-label="Cleanup image loading"');
  expect(submitted).toBe(false);
});

it("shows the original immediately when the initial state is known to have no saved cleanup", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupPhotoCanvas, {
      projectId: "41",
      signId: "7",
      photoVersionId: "91",
      assetUrl: "/survey.png",
      initialCleanupKnown: true,
      initialCleanupAssetUrl: null,
      width: 600,
      height: 400,
      signName: "Current sign",
      onImageLoad: () => {},
      onCommitted: () => {},
      statusTarget: null,
      adapter: {
        load: async () => {
          throw new Error("not available");
        },
        submit: async () => {
          throw new Error("unexpected mutation");
        },
      },
    }),
  );
  expect(html).toContain('src="/survey.png"');
  expect(html).not.toContain('aria-label="Cleanup image loading"');
});

it("edits a generated 3D sign placement without overlaying its 2D artwork", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupComparison, {
      beforeUrl: "/original.png",
      afterUrl: "/generated-day.png",
      afterArtworks: [
        {
          id: "artwork-1",
          assetUrl: "/logo.svg",
          widthPixels: 320,
          heightPixels: 180,
        },
      ],
      artworkPlacementKey: "signflow:mockup-artwork-placement:11:19",
      generatedSignPlacement: true,
      position: 0,
      onPositionChange: () => {},
    }),
  );

  expect(html).toContain('src="/generated-day.png"');
  expect(html).toContain(
    'aria-label="Move generated 3D sign; drag to reposition, use arrow keys to move, plus and minus resize"',
  );
  expect(html).not.toContain('src="/logo.svg"');
  expect(html).toContain('aria-label="Resize generated 3D sign"');
});

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CleanupPhotoCanvas } from "./cleanup-controls-session";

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

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CleanupPhotoCanvas } from "./cleanup-controls-session";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("keeps the true Survey photo visible and performs no cleanup mutation during initial render", () => {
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
  expect(html).toContain('src="/survey.png"');
  expect(html).toContain("Loading Cleanup history");
  expect(submitted).toBe(false);
});

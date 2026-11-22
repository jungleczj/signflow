import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MockupPhotoActionBar } from "./mockup-editor";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("offers Build Proposal until a persisted proposal exists", () => {
  const html = renderToStaticMarkup(React.createElement(MockupPhotoActionBar));
  expect(html).toContain('aria-label="Build Proposal"');
  expect(html).not.toContain('aria-label="Edit Proposal"');
});

it("shows Edit Proposal for persisted proposal evidence without claiming a new save", () => {
  const html = renderToStaticMarkup(
    <MockupPhotoActionBar proposalExists proposalExpanded />,
  );
  expect(html).toContain('aria-label="Edit Proposal"');
  expect(html).toContain('aria-expanded="true"');
  expect(html).not.toContain("Saved successfully");
});

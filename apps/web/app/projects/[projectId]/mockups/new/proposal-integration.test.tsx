import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { projectProposalHref } from "../../../project-ui-model";
import { MockupPhotoActionBar } from "./mockup-editor";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("offers Build Proposal until a persisted proposal exists", () => {
  const html = renderToStaticMarkup(React.createElement(MockupPhotoActionBar));
  expect(html).toContain('aria-label="Build Proposal"');
  expect(html).not.toContain('aria-label="Edit Proposal"');
});

it("targets the dedicated proposal editor route instead of an in-page panel", () => {
  expect(projectProposalHref("42")).toBe("/projects/42/proposal");
  expect(projectProposalHref("42", { signId: "8", photoId: "72" })).toBe(
    "/projects/42/proposal?signId=8&photoId=72",
  );
});

it("shows Edit Proposal for persisted proposal evidence without claiming a new save", () => {
  const html = renderToStaticMarkup(<MockupPhotoActionBar proposalExists />);
  expect(html).toContain('aria-label="Edit Proposal"');
  expect(html).not.toContain('aria-label="Build Proposal"');
  expect(html).not.toContain("Saved successfully");
});

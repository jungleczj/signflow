import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import {
  CleanupComparison,
  CleanupToolbar,
  CleanupOptions,
  CleanupSelection,
} from "./cleanup-controls";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("renders real two-image comparison with an accessible movable divider", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupComparison, {
      beforeUrl: "/before.png",
      afterUrl: "/after.png",
      position: 50,
      onPositionChange: () => {},
    }),
  );
  expect(html).toContain('src="/before.png"');
  expect(html).toContain('src="/after.png"');
  expect(html).toContain('role="slider"');
  expect(html).toContain('aria-valuenow="50"');
  expect(html).toContain("inset(0 0 0 50%)");
  expect(html).not.toContain("filter:");
});

it("offers bounded correction and explicit candidate decisions without inventing a cleanup result", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupOptions, {
      prompt: "",
      onPromptChange: () => {},
      maskTarget: null,
      onMaskTargetChange: () => {},
      removeCount: 1,
      keepCount: 0,
      onClearMasks: () => {},
      onAddRectangle: () => {},
      busy: false,
      canGenerate: true,
      canApply: true,
      hasCandidate: true,
      unavailableReason: null,
      feedback: null,
      onGenerate: () => {},
      onApply: () => {},
      onDiscard: () => {},
      candidates: [],
      onCandidateSelect: () => {},
    }),
  );
  expect(html).toContain('maxLength="500"');
  expect(html).toContain("Remove remaining sign parts");
  expect(html).toContain("No selection is required before detection");
  expect(html).toContain("Adjust detection or repair an area (optional)");
  expect(html).toContain("500 chars left");
  expect(html).toContain(">Apply</button>");
  expect(html).toContain(">Discard</button>");
  expect(html).toContain('aria-label="Selection left (%)"');
});

it("lets an unapplied candidate be corrected with a new local mask before Apply", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupOptions, {
      prompt: "",
      onPromptChange: () => {},
      correctionGoal: "REPAIR_SEAM",
      canRefine: true,
      maskTarget: "remove",
      onMaskTargetChange: () => {},
      removeCount: 1,
      keepCount: 0,
      onClearMasks: () => {},
      onAddRectangle: () => {},
      busy: false,
      canGenerate: true,
      canApply: false,
      hasCandidate: true,
      unavailableReason: null,
      feedback: null,
      onGenerate: () => {},
      onApply: () => {},
      onDiscard: () => {},
      candidates: [],
      onCandidateSelect: () => {},
    }),
  );
  const removeButton = html.match(/<button[^>]*>Remove area<\/button>/)?.[0];
  expect(removeButton).toBeTruthy();
  expect(removeButton).not.toContain("disabled");
  expect(html).toContain(">Refine</button>");
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Apply<\/button>/);
});

it("offers a manual baseline start independently of model availability", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupOptions, {
      prompt: "",
      onPromptChange: () => {},
      maskTarget: null,
      onMaskTargetChange: () => {},
      removeCount: 0,
      keepCount: 0,
      onClearMasks: () => {},
      onAddRectangle: () => {},
      busy: false,
      canGenerate: false,
      canApply: false,
      hasCandidate: false,
      needsInitialization: true,
      canInitialize: true,
      onInitialize: () => {},
      unavailableReason: "Automatic detection is unavailable.",
      feedback: null,
      onGenerate: () => {},
      onApply: () => {},
      onDiscard: () => {},
      candidates: [],
      onCandidateSelect: () => {},
    }),
  );
  const startButton = html.match(
    /<button[^>]*>Start manual cleanup<\/button>/,
  )?.[0];
  expect(startButton).toBeTruthy();
  expect(startButton).not.toContain("disabled");
});

it("renders keep and remove selections independently with non-color labels", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupSelection, {
      target: "keep",
      removeMask: [
        [
          { x: 0.1, y: 0.1 },
          { x: 0.2, y: 0.1 },
          { x: 0.2, y: 0.2 },
        ],
      ],
      keepMask: [
        [
          { x: 0.3, y: 0.3 },
          { x: 0.4, y: 0.3 },
          { x: 0.4, y: 0.4 },
        ],
      ],
      onAddPolygon: () => {},
    }),
  );
  expect(html).toContain("Remove area 1");
  expect(html).toContain("Keep area 1");
  expect(html).toContain("0.3,0.3 0.4,0.3 0.4,0.4");
});

it("disables generation when capability or UI acceptance is absent and keeps Original available", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupToolbar, {
      available: false,
      unavailableReason: "Cleanup models have not been approved.",
      writesApproved: false,
      busy: false,
      canRestore: true,
      candidateReady: false,
      menuOpen: false,
      onDetect: () => {},
      onRestore: () => {},
      onMenuChange: () => {},
    }),
  );
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Cleanup/);
  expect(html).toContain("Original");
  expect(html).toContain("Cleanup models have not been approved.");
});

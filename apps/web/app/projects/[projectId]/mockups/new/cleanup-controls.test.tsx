import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import {
  CleanupComparison,
  CleanupProgressOverlay,
  CleanupStatusPanel,
  CleanupToolbar,
  CleanupOptions,
  CleanupSelection,
} from "./cleanup-controls";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("shows a full-photo accessible progress layer only while cleanup is running", () => {
  const busy = renderToStaticMarkup(
    React.createElement(CleanupProgressOverlay, {
      busy: true,
      message: "Rebuilding the sign area…",
    }),
  );
  expect(busy).toContain('role="status"');
  expect(busy).toContain('aria-busy="true"');
  expect(busy).toContain("Rebuilding the sign area…");
  expect(busy).toContain("progressOverlay");

  const idle = renderToStaticMarkup(
    React.createElement(CleanupProgressOverlay, {
      busy: false,
      message: "Rebuilding the sign area…",
    }),
  );
  expect(idle).toBe("");
});

it("renders a dismissible cleanup status panel for detection failures", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupStatusPanel, {
      message: "Sign detection failed. Your active photo is unchanged.",
      tone: "error",
      onDismiss: () => {},
    }),
  );
  expect(html).toContain('role="alert"');
  expect(html).toContain("Sign detection failed");
  expect(html).toContain('aria-label="Dismiss Cleanup message"');
});

it("renders real two-image comparison with an accessible movable divider", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupComparison, {
      beforeUrl: "/before.png",
      afterUrl: "/after.png",
      position: 50,
      animateReveal: true,
      onPositionChange: () => {},
    }),
  );
  expect(html).toContain('src="/before.png"');
  expect(html).toContain('src="/after.png"');
  expect(html).toContain('role="slider"');
  expect(html).toContain('type="range"');
  expect(html).toContain('min="0"');
  expect(html).toContain('max="100"');
  expect(html).toContain('step="5"');
  expect(html).toContain('aria-valuenow="50"');
  expect(html).toContain("inset(0 50% 0 0)");
  expect(html).toContain("revealAnimated");
  expect(html).toContain(">After</span>");
  expect(html).not.toContain("Candidate</span>");
  expect(html).not.toContain("filter:");
});

it("keeps the saved after visible at position zero while eagerly loading the clipped before image", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupComparison, {
      beforeUrl: "/before.png",
      afterUrl: "/after.png",
      position: 0,
      onPositionChange: () => {},
    }),
  );
  expect(html).toContain("inset(0 100% 0 0)");
  expect(html).toContain('aria-valuenow="0"');
  expect(html).toContain('aria-valuetext="0% before cleanup"');
  expect(html).toContain('src="/before.png"');
  expect(html).toContain('loading="eager"');
  expect(html).toContain('fetchPriority="low"');
  expect(html.match(/rel="preload" as="image"/g)).toHaveLength(1);
  expect(html).toMatch(/alt="After cleanup"[^>]*fetchPriority="high"/);
});

it("raises the original image priority once the comparison reveals it", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupComparison, {
      beforeUrl: "/before.png",
      afterUrl: "/after.png",
      position: 50,
      onPositionChange: () => {},
    }),
  );
  expect(html).toMatch(/alt="Before cleanup"[^>]*fetchPriority="high"/);
  expect(html).toMatch(/alt="After cleanup"[^>]*fetchPriority="high"/);
});

it("offers bounded correction without requiring a separate save action", () => {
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
      hasCandidate: true,
      unavailableReason: null,
      feedback: null,
      onGenerate: () => {},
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
  expect(html).not.toContain(">Apply</button>");
  expect(html).toContain(">Discard</button>");
  expect(html).toContain('aria-label="Selection left (%)"');
});

it("lets a candidate be corrected with a new local mask without an Apply button", () => {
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
      hasCandidate: true,
      unavailableReason: null,
      feedback: null,
      onGenerate: () => {},
      onDiscard: () => {},
      candidates: [],
      onCandidateSelect: () => {},
    }),
  );
  const removeButton = html.match(/<button[^>]*>Remove area<\/button>/)?.[0];
  expect(removeButton).toBeTruthy();
  expect(removeButton).not.toContain("disabled");
  expect(html).toContain(">Refine</button>");
  expect(html).not.toContain(">Apply</button>");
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
      hasCandidate: false,
      needsInitialization: true,
      canInitialize: true,
      onInitialize: () => {},
      unavailableReason: "Automatic detection is unavailable.",
      feedback: null,
      onGenerate: () => {},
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
      writesApproved: false,
      busy: false,
      canRestore: true,
      menuOpen: false,
      onDetect: () => {},
      onRestore: () => {},
      onMenuChange: () => {},
    }),
  );
  expect(html).toMatch(/<button[^>]*disabled[^>]*>Cleanup/);
  expect(html).toContain("Original");
  expect(html).toContain("Cleanup unavailable");
  expect(html).not.toContain("models have not been approved");
});

it("keeps the direct Cleanup action available when a legacy candidate remains", () => {
  const html = renderToStaticMarkup(
    React.createElement(CleanupToolbar, {
      available: true,
      writesApproved: true,
      busy: false,
      canRestore: true,
      menuOpen: false,
      onDetect: () => {},
      onRestore: () => {},
      onMenuChange: () => {},
    }),
  );
  const cleanupButton = html.match(/<button[^>]*>Cleanup<\/button>/)?.[0];
  expect(cleanupButton).toBeTruthy();
  expect(cleanupButton).not.toContain("disabled");
});

import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AutomaticCleanupOptions } from "./cleanup-automatic-options";
(globalThis as typeof globalThis & { React: typeof React }).React = React;
it("offers iterative image-model repair without detection or drawing controls", () => {
  const noop = () => {};
  const html = renderToStaticMarkup(
    React.createElement(AutomaticCleanupOptions, {
      prompt: "",
      onPromptChange: noop,
      goal: "REMOVE_RESIDUAL",
      onGoalChange: noop,
      busy: false,
      hasCandidate: true,
      canRepair: true,
      canDetect: true,
      canGenerate: true,
      canApply: true,
      canDiscard: true,
      onDetect: noop,
      onGenerate: noop,
      onApply: noop,
      onDiscard: noop,
      candidates: [],
      selectedId: null,
      onCandidateSelect: noop,
      feedback: null,
    }),
  );
  expect(html).toContain("Repair automatically");
  expect(html).not.toContain("image model");
  expect(html).not.toContain("Gemini");
  expect(html).not.toContain(">Apply</button>");
  expect(html).not.toContain("Remove area");
  expect(html).not.toContain("Keyboard selection");
  expect(html).not.toContain("Start manual cleanup");
  expect(html).not.toContain("Detect again");
  expect(html).not.toContain("Auto-detect repair");
});

it("does not ask the user to choose between detected sign candidates", () => {
  const noop = () => {};
  const html = renderToStaticMarkup(
    React.createElement(AutomaticCleanupOptions, {
      prompt: "Remove the red sign",
      onPromptChange: noop,
      goal: "REMOVE_RESIDUAL",
      onGoalChange: noop,
      busy: false,
      hasCandidate: false,
      canRepair: true,
      canDetect: true,
      canGenerate: false,
      canApply: false,
      canDiscard: false,
      onDetect: noop,
      onGenerate: noop,
      onApply: noop,
      onDiscard: noop,
      candidates: [
        { id: "red", label: "Red box" },
        { id: "blue", label: "Blue box" },
      ],
      selectedId: null,
      onCandidateSelect: noop,
      feedback: null,
    }),
  );
  expect(html).not.toContain("Confirm the detected target");
  expect(html).not.toContain("Red box");
  expect(html).not.toContain("Blue box");
  expect(html).toContain("Remove the red sign");
});

it("keeps a visible submit button when a persisted repair is temporarily unavailable", () => {
  const noop = () => {};
  const html = renderToStaticMarkup(
    React.createElement(AutomaticCleanupOptions, {
      prompt: "Repair the remaining light spill",
      onPromptChange: noop,
      goal: "REPAIR_TEXTURE",
      onGoalChange: noop,
      busy: false,
      hasCandidate: true,
      canRepair: true,
      canDetect: false,
      canGenerate: false,
      canApply: false,
      canDiscard: false,
      onDetect: noop,
      onGenerate: noop,
      onApply: noop,
      onDiscard: noop,
      candidates: [],
      selectedId: null,
      onCandidateSelect: noop,
      feedback: null,
    }),
  );

  const submit = html.match(
    /<button[^>]*>Repair automatically<\/button>/,
  )?.[0];
  expect(submit).toBeTruthy();
  expect(submit).toContain("disabled");
});

it("keeps temporary preview controls free of provider and status details", () => {
  const noop = () => {};
  const html = renderToStaticMarkup(
    React.createElement(AutomaticCleanupOptions, {
      prompt: "",
      onPromptChange: noop,
      goal: "REMOVE_RESIDUAL",
      onGoalChange: noop,
      busy: false,
      hasCandidate: true,
      canRepair: false,
      canDetect: false,
      canGenerate: false,
      canApply: true,
      canDiscard: true,
      onDetect: noop,
      onGenerate: noop,
      onApply: noop,
      onDiscard: noop,
      candidates: [],
      selectedId: null,
      onCandidateSelect: noop,
      feedback: null,
      previewOnly: true,
    }),
  );
  expect(html).not.toContain("Gemini");
  expect(html).toContain(">Apply</button>");
  expect(html).toContain("Discard preview");
  expect(html).not.toContain("Correction note");
});

it("offers detection while a temporary preview has no candidate yet", () => {
  const noop = () => {};
  const html = renderToStaticMarkup(
    React.createElement(AutomaticCleanupOptions, {
      prompt: "",
      onPromptChange: noop,
      goal: "REMOVE_RESIDUAL",
      onGoalChange: noop,
      busy: false,
      hasCandidate: false,
      canRepair: false,
      canDetect: true,
      canGenerate: false,
      canApply: false,
      canDiscard: false,
      onDetect: noop,
      onGenerate: noop,
      onApply: noop,
      onDiscard: noop,
      candidates: [],
      selectedId: null,
      onCandidateSelect: noop,
      feedback: null,
      previewOnly: true,
    }),
  );
  expect(html).toContain("Run detection");
});

it("asks for an explicit visual review when the preview fails fill QA", () => {
  const noop = () => {};
  const previewProps = {
    prompt: "",
    onPromptChange: noop,
    goal: "REMOVE_RESIDUAL" as const,
    onGoalChange: noop,
    busy: false,
    hasCandidate: true,
    canRepair: false,
    canDetect: true,
    canGenerate: false,
    canApply: false,
    canDiscard: true,
    onDetect: noop,
    onGenerate: noop,
    onApply: noop,
    onDiscard: noop,
    candidates: [],
    selectedId: null,
    onCandidateSelect: noop,
    feedback: "The seam or texture score needs visual review.",
    previewOnly: true,
    visualReviewRequired: true,
    visualReviewConfirmed: false,
    onVisualReview: noop,
  };
  const html = renderToStaticMarkup(
    React.createElement(AutomaticCleanupOptions, previewProps),
  );

  expect(html).toContain("Confirm visual review");
  expect(html).toContain('aria-pressed="false"');
  expect(html).toContain(">Apply</button>");
});

it("offers same-mask residual refinement for a temporary preview candidate", () => {
  const noop = () => {};
  const html = renderToStaticMarkup(
    React.createElement(AutomaticCleanupOptions, {
      prompt: "",
      onPromptChange: noop,
      goal: "REMOVE_RESIDUAL",
      onGoalChange: noop,
      busy: false,
      hasCandidate: true,
      canRepair: true,
      canDetect: false,
      canGenerate: true,
      canApply: false,
      canDiscard: true,
      onDetect: noop,
      onGenerate: noop,
      onApply: noop,
      onDiscard: noop,
      candidates: [],
      selectedId: null,
      onCandidateSelect: noop,
      feedback: null,
      previewOnly: true,
      visualReviewRequired: true,
      visualReviewConfirmed: false,
      onVisualReview: noop,
    }),
  );

  expect(html).toContain("Repair automatically");
  expect(html).toContain("Remove remaining sign parts");
  expect(html).toContain("Repair the wall texture");
  expect(html).toContain("Repair the edge seam");
  expect(html).not.toContain("Run Gemini preview");
  expect(html).not.toContain("Correction note");
});

it("offers a new cleanup using the previous detection after Restore", () => {
  const noop = () => {};
  const html = renderToStaticMarkup(
    React.createElement(AutomaticCleanupOptions, {
      prompt: "",
      onPromptChange: noop,
      goal: "REMOVE_RESIDUAL",
      onGoalChange: noop,
      busy: false,
      hasCandidate: false,
      canRepair: true,
      canDetect: true,
      canGenerate: true,
      canApply: false,
      canDiscard: false,
      onDetect: noop,
      onGenerate: noop,
      onApply: noop,
      onDiscard: noop,
      candidates: [],
      selectedId: null,
      onCandidateSelect: noop,
      feedback: null,
      previewOnly: true,
      reuseDetectedArea: true,
    }),
  );

  expect(html).toContain("Clean with previous detection");
  expect(html).toContain("Detect again");
  expect(html).not.toContain("Run Gemini preview");
});

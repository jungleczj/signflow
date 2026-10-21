import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { AutomaticCleanupOptions } from "./cleanup-automatic-options";
(globalThis as typeof globalThis & { React: typeof React }).React = React;
it("uses model detection and offers automatic repair without drawing tools", () => {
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
    }),
  );
  expect(html).toContain("Auto-detect repair");
  expect(html).toContain("No manual selection is needed");
  expect(html).toContain(">Apply</button>");
  expect(html).not.toContain("Remove area");
  expect(html).not.toContain("Keyboard selection");
  expect(html).not.toContain("Start manual cleanup");
});

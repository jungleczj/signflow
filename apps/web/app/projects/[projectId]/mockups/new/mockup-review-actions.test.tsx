import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import {
  MockupGenerateActions,
  mockupGenerationFailureMessage,
} from "./mockup-editor";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it.each([
  "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED",
  "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
  "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED",
])("removes the requested review copy and controls for %s", (errorCode) => {
  const html = renderToStaticMarkup(
    <MockupGenerateActions
      onGenerate={() => {}}
      busy={false}
      hasSavedMockup
      error={mockupGenerationFailureMessage(errorCode, null, "MANUAL_REVIEW")}
      onAcceptReview={() => {}}
      canRestoreArchived={false}
      restoreBusy={false}
      onRestore={() => {}}
    />,
  );
  expect(html).not.toContain("selected Face or Return color needs");
  expect(html).not.toContain("Review the DAY and NIGHT candidates");
  expect(html).not.toContain("could not be confirmed at the selected position");
  expect(html).not.toContain("Open each available candidate image");
  expect(html).not.toContain("Review DAY candidate");
  expect(html).not.toContain("Review NIGHT candidate");
  expect(html).not.toContain("Save reviewed mockup");
  expect(html).not.toMatch(/needs review|review is required|pending/i);
  expect(html).toContain("Update Mockup");
});

it("keeps unrelated failures visible", () => {
  const html = renderToStaticMarkup(
    <MockupGenerateActions
      onGenerate={() => {}}
      busy={false}
      hasSavedMockup={false}
      error="Connection lost. Try again."
      canRestoreArchived={false}
      restoreBusy={false}
      onRestore={() => {}}
    />,
  );
  expect(html).toContain('role="alert"');
  expect(html).toContain("Connection lost. Try again.");
});

it.each([
  "MOCKUP_DAY_FAILED_NIGHT_REVIEW_REQUIRED",
  "MOCKUP_DAY_FAILED_DAY_SCENE_NOT_TRANSFORMED",
])(
  "shows a traceable failure when only the NIGHT candidate was retained: %s",
  (errorCode) => {
    const html = renderToStaticMarkup(
      <MockupGenerateActions
        onGenerate={() => {}}
        busy={false}
        hasSavedMockup={false}
        error={mockupGenerationFailureMessage(
          errorCode,
          "trace-partial-night",
          "MANUAL_REVIEW",
        )}
        canRestoreArchived={false}
        restoreBusy={false}
        onRestore={() => {}}
      />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("DAY image could not be completed");
    expect(html).toContain("Your saved image is unchanged");
    expect(html).toContain("Reference ID: trace-partial-night");
  },
);

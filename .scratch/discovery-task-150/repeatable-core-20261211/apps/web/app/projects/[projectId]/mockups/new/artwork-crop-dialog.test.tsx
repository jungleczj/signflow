import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import {
  ArtworkReplacementConfirmation,
  artworkSaveFailureMessage,
  cropDialogActivityState,
  isRetryableArtworkSaveFailure,
  savedPhotoMockupGenerationIdForReplacement,
  shouldRejectBackgroundRemoval,
} from "./artwork-crop-dialog";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("renders saved-mockup replacement choices as polished icon actions", () => {
  const html = renderToStaticMarkup(
    React.createElement(ArtworkReplacementConfirmation, {
      onKeep: vi.fn(),
      onReplace: vi.fn(),
    }),
  );

  expect(html).toContain('role="alertdialog"');
  expect(html).toContain("Keep Current Mockup");
  expect(html).toContain("Replace Artwork");
  expect(html).toContain("<svg");
  expect(html.match(/<svg/g)).toHaveLength(2);
  expect(html).toContain("secondaryButton");
  expect(html).toContain("primaryButton");
});

it("keeps crop actions locked but allows dismissal while replacement awaits confirmation", () => {
  expect(cropDialogActivityState(false, null, true)).toEqual({
    processing: false,
    actionsDisabled: true,
  });
  expect(cropDialogActivityState(false, null, false)).toEqual({
    processing: false,
    actionsDisabled: false,
  });
  expect(cropDialogActivityState(false, "CROP", false)).toEqual({
    processing: true,
    actionsDisabled: true,
  });
  expect(cropDialogActivityState(false, null, false, true)).toEqual({
    processing: false,
    actionsDisabled: true,
  });
});

it("recognizes the current photo's saved 3D mockup when it was generated without Cleanup", () => {
  expect(
    savedPhotoMockupGenerationIdForReplacement({
      id: "generation-42",
      dayUrl: "/saved/day.png",
      nightUrl: null,
    }),
  ).toBe("generation-42");
});

it("recognizes saved DAY/NIGHT assets even when the current generation status is FAILED", () => {
  expect(
    savedPhotoMockupGenerationIdForReplacement({
      id: "generation-43",
      dayUrl: "/saved/day.png",
      nightUrl: "/saved/night.png",
    }),
  ).toBe("generation-43");
});

it("does not treat a failed generation with no saved image as an existing mockup", () => {
  expect(
    savedPhotoMockupGenerationIdForReplacement({
      id: "generation-44",
      dayUrl: null,
      nightUrl: null,
    }),
  ).toBeNull();
});

it("blocks background removal when no pixels were removed or output is all transparent", () => {
  const transparent = new Uint8ClampedArray([0, 0, 0, 0]);
  const visible = new Uint8ClampedArray([20, 30, 40, 1]);
  expect(shouldRejectBackgroundRemoval(0, visible)).toBe(true);
  expect(shouldRejectBackgroundRemoval(1, transparent)).toBe(true);
  expect(shouldRejectBackgroundRemoval(1, visible)).toBe(false);
});

it("offers save retry only when the upload outcome is uncertain", () => {
  expect(isRetryableArtworkSaveFailure(new TypeError("Failed to fetch"))).toBe(
    true,
  );
  expect(
    isRetryableArtworkSaveFailure(new SyntaxError("Unexpected end of JSON")),
  ).toBe(true);
  expect(
    isRetryableArtworkSaveFailure(
      new Error("PROJECT_ASSET_UPLOAD_RESPONSE_INVALID"),
    ),
  ).toBe(true);
  expect(
    isRetryableArtworkSaveFailure(
      new Error(
        "PROJECT_ASSET_RECORD_FAILED (MOCKUP_GENERATION_CURRENT_CONFLICT)",
      ),
    ),
  ).toBe(false);
  expect(
    isRetryableArtworkSaveFailure(
      new Error("PROJECT_ASSET_RECORD_FAILED (MOCKUP_JOB_ALREADY_RUNNING)"),
    ),
  ).toBe(false);
  expect(
    artworkSaveFailureMessage(
      new Error(
        "PROJECT_ASSET_RECORD_FAILED (MOCKUP_GENERATION_CURRENT_CONFLICT)",
      ),
    ),
  ).toContain("Apply again to check the latest version");
  expect(
    artworkSaveFailureMessage(
      new Error("PROJECT_ASSET_RECORD_FAILED (MOCKUP_JOB_ALREADY_RUNNING)"),
    ),
  ).toContain("Wait for it to finish");
  expect(
    artworkSaveFailureMessage(new Error("ARTWORK_CONFLICT_REFRESH_FAILED")),
  ).toContain("Refresh the page before editing again");
  expect(
    isRetryableArtworkSaveFailure(new Error("PROJECT_ASSET_UPLOAD_FAILED")),
  ).toBe(false);
});

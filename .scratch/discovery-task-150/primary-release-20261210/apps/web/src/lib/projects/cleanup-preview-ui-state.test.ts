import { describe, expect, it } from "vitest";
import { cleanupPreviewAction } from "./cleanup-preview-client";
import {
  INITIAL_CLEANUP_PREVIEW_UI_STATE,
  cleanupPreviewUiReducer,
} from "./cleanup-preview-ui-state";

const candidate = {
  assetUrl: "data:image/png;base64,AA==",
  width: 800,
  height: 600,
  label: "Storefront sign",
  confidence: 0.95,
  maskMarginPx: 18,
  continuationId: "opaque-continuation",
  qaPassed: true,
  reviewed: false,
};

describe("Cleanup preview UI state", () => {
  it("keeps the detection continuation after applying and restoring a preview", () => {
    const ready = cleanupPreviewUiReducer(INITIAL_CLEANUP_PREVIEW_UI_STATE, {
      type: "PREVIEW_READY",
      candidate,
    });
    const applied = cleanupPreviewUiReducer(ready, { type: "APPLY" });
    const restored = cleanupPreviewUiReducer(applied, { type: "RESTORE" });

    expect(restored).toEqual({
      candidate: null,
      applied: false,
      continuationId: "opaque-continuation",
    });
    expect(cleanupPreviewAction(restored.continuationId)).toBe("REFINE");
  });

  it("clears an expired continuation so the next Cleanup performs detection", () => {
    const ready = cleanupPreviewUiReducer(INITIAL_CLEANUP_PREVIEW_UI_STATE, {
      type: "PREVIEW_READY",
      candidate,
    });
    const expired = cleanupPreviewUiReducer(ready, {
      type: "CONTINUATION_INVALID",
    });

    expect(expired).toEqual({
      candidate: { ...candidate, continuationId: "" },
      applied: false,
      continuationId: null,
    });
  });

  it("resets both the image and continuation when the photo context changes", () => {
    const ready = cleanupPreviewUiReducer(INITIAL_CLEANUP_PREVIEW_UI_STATE, {
      type: "PREVIEW_READY",
      candidate,
    });

    expect(cleanupPreviewUiReducer(ready, { type: "RESET" })).toEqual(
      INITIAL_CLEANUP_PREVIEW_UI_STATE,
    );
  });
});

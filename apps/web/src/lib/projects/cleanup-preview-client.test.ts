import { describe, expect, it } from "vitest";
import {
  cleanupPreviewAction,
  createCleanupPreviewDeadline,
  createCleanupPreviewFormData,
} from "./cleanup-preview-client";

describe("Cleanup preview request deadlines", () => {
  it("forwards caller cancellation without reporting a timeout", () => {
    const caller = new AbortController();
    const request = createCleanupPreviewDeadline(caller.signal, 1000);

    caller.abort();

    expect(request.signal.aborted).toBe(true);
    expect(request.timedOut()).toBe(false);
  });

  it("aborts the request when its deadline expires", async () => {
    const caller = new AbortController();
    const request = createCleanupPreviewDeadline(caller.signal, 5);

    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(request.signal.aborted).toBe(true);
    expect(request.timedOut()).toBe(true);
    expect(caller.signal.aborted).toBe(false);
  });
});

describe("Cleanup preview request form", () => {
  it("reuses an in-memory detection after Restore and detects again when no token remains", () => {
    const retainedAfterRestore = "opaque-continuation";

    expect(cleanupPreviewAction(retainedAfterRestore)).toBe("REFINE");
    expect(cleanupPreviewAction(null)).toBe("DETECT");
  });

  it("reuses the existing detection token instead of requesting another detection", async () => {
    const form = createCleanupPreviewFormData({
      signId: "7",
      photoVersionId: "91",
      image: new Blob(["source-photo"], { type: "image/png" }),
      continuationId: "opaque-continuation",
      goal: "REMOVE_RESIDUAL",
    });

    expect(form.get("action")).toBe("REFINE");
    expect(form.get("continuationId")).toBe("opaque-continuation");
    expect(form.get("goal")).toBe("REMOVE_RESIDUAL");
    expect(form.get("signId")).toBe("7");
    expect(form.get("photoVersionId")).toBe("91");
    await expect((form.get("image") as File).text()).resolves.toBe(
      "source-photo",
    );
  });

  it("runs a fresh detection when no previous detection token is available", () => {
    const form = createCleanupPreviewFormData({
      signId: "7",
      photoVersionId: "91",
      image: new Blob(["source-photo"], { type: "image/png" }),
    });

    expect(form.get("action")).toBe("DETECT");
    expect(form.has("continuationId")).toBe(false);
    expect(form.has("goal")).toBe(false);
  });
});

export function createCleanupPreviewDeadline(
  callerSignal: AbortSignal,
  timeoutMs: number,
): { signal: AbortSignal; timedOut: () => boolean } {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1)
    throw new RangeError("CLEANUP_PREVIEW_TIMEOUT_INVALID");
  const deadline = AbortSignal.timeout(timeoutMs);
  return {
    signal: AbortSignal.any([callerSignal, deadline]),
    timedOut: () => deadline.aborted,
  };
}

export function cleanupPreviewAction(
  continuationId: string | null | undefined,
): "DETECT" | "REFINE" {
  return continuationId ? "REFINE" : "DETECT";
}

export function createCleanupPreviewFormData(input: {
  signId: string;
  photoVersionId: string;
  image: Blob;
  continuationId?: string | null;
  goal?: "REMOVE_RESIDUAL" | "REPAIR_TEXTURE" | "REPAIR_SEAM";
}): FormData {
  const form = new FormData();
  form.set("signId", input.signId);
  form.set("photoVersionId", input.photoVersionId);
  const action = cleanupPreviewAction(input.continuationId);
  form.set("action", action);
  if (action === "REFINE" && input.continuationId) {
    form.set("continuationId", input.continuationId);
    form.set("goal", input.goal ?? "REMOVE_RESIDUAL");
  } else {
    form.set("action", "DETECT");
  }
  form.set("image", input.image, "survey-photo");
  return form;
}

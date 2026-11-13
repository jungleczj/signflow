import {
  validateMockupTextComposition,
  type MockupTextLineInput,
} from "@signflow/vertical-signage/mockup-text-composition";
import {
  buildMockupPrompt,
  type MockupPromptPlacement,
  type MockupPromptSpec,
} from "@signflow/vertical-signage/mockup-prompt";
import type {
  TextArtworkInput,
  PreparedTextComposition,
} from "./mockup-text-prepare";

export async function prepareTextComposition(
  input: Readonly<{
    projectId: string;
    signId: string;
    photoVersionId: string;
    textLines: readonly MockupTextLineInput[];
    artworkElements: readonly TextArtworkInput[];
  }>,
  fetcher: typeof fetch = fetch,
): Promise<PreparedTextComposition> {
  const { projectId, ...body } = input;
  const response = await fetcher(
    `/api/projects/${encodeURIComponent(projectId)}/mockup/text-composition`,
    {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  const payload = await response.json();
  if (!response.ok)
    throw new Error(
      typeof payload.code === "string"
        ? payload.code
        : "MOCKUP_TEXT_PREPARATION_FAILED",
    );
  const prepared = payload.prepared as PreparedTextComposition;
  validateMockupTextComposition(prepared.composition);
  if (
    typeof prepared.svg !== "string" ||
    prepared.svg.length > 12 * 1024 * 1024
  )
    throw new Error("MOCKUP_TEXT_PREPARATION_INVALID");
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(prepared.svg),
      ),
    ),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
  if (
    hash !== prepared.composition.artworkHash ||
    JSON.stringify(prepared.spec.composition) !==
      JSON.stringify(prepared.composition)
  )
    throw new Error("MOCKUP_TEXT_PREPARATION_INVALID");
  buildMockupPrompt(prepared.spec, prepared.placement, "DAY");
  return prepared;
}
export function textGenerationError(error: unknown): string {
  const code = error instanceof Error ? error.message : "";
  if (code === "MOCKUP_TEXT_FONT_UNAVAILABLE")
    return "This font or weight cannot be generated yet. Choose Inter Regular, Medium, Semibold or Bold.";
  if (
    code === "MOCKUP_TEXT_GLYPH_UNAVAILABLE" ||
    code === "MOCKUP_TEXT_DIRECTION_UNSUPPORTED" ||
    code === "MOCKUP_TEXT_LAYOUT_UNSUPPORTED" ||
    code === "MOCKUP_TEXT_CONTROL_UNSUPPORTED"
  )
    return "This text contains characters or a layout that the selected font cannot publish. Edit the text and try again.";
  if (
    code === "MOCKUP_TEXT_PLACEMENT_OUTSIDE_PHOTO" ||
    code === "INVALID_MOCKUP_PLACEMENT"
  )
    return "Keep every text and artwork layer completely inside the photo before generating.";
  if (code === "MOCKUP_TEXT_PHOTO_CHANGED")
    return "The photo changed. Return to the original photo and generate again.";
  if (code === "UNSUPPORTED_FLAT_SIGN_LIGHTING")
    return "Choose Non-illuminated lighting for flat graphics before generating.";
  if (code === "MOCKUP_TEXT_SIGN_TYPE_REQUIRED")
    return "Choose a sign type for every text line before generating.";
  return "The text composition could not be prepared. Your text draft is retained. Check its settings and try again.";
}
export type TextCompositionSnapshot = Readonly<{
  spec: MockupPromptSpec;
  placement: MockupPromptPlacement;
  artworkVersionId: string;
}>;

export async function persistPreparedTextArtwork(
  prepared: PreparedTextComposition,
  d: Readonly<{
    current: () => boolean;
    existingArtworkId: () => string | null;
    inspect: () => Promise<{
      generationId: string | null;
      inProgress: boolean;
    }>;
    confirm: (generationId: string) => Promise<boolean>;
    upload: (
      file: File,
      expectedCurrentGenerationId: string | null,
      idempotencyKey: string,
    ) => Promise<string | null>;
  }>,
): Promise<string | null> {
  if (!d.current()) throw new Error("MOCKUP_TEXT_PHOTO_CHANGED");
  const existing = d.existingArtworkId();
  if (existing) return existing;
  const current = await d.inspect();
  if (!d.current()) throw new Error("MOCKUP_TEXT_PHOTO_CHANGED");
  if (current.inProgress) throw new Error("MOCKUP_JOB_ALREADY_RUNNING");
  if (current.generationId && !(await d.confirm(current.generationId)))
    return null;
  if (!d.current()) throw new Error("MOCKUP_TEXT_PHOTO_CHANGED");
  const assetId = await d.upload(
    new File([prepared.svg], "text-composition.svg", { type: "image/svg+xml" }),
    current.generationId,
    `text-${prepared.composition.artworkHash}-${current.generationId ?? "new"}`,
  );
  if (!d.current()) throw new Error("MOCKUP_TEXT_PHOTO_CHANGED");
  return assetId;
}

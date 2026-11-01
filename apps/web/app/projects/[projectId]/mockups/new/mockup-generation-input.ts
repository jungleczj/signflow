import {
  buildMockupPrompt,
  type MockupPromptPlacement,
  type MockupPromptSpec,
  MockupColor,
} from "@signflow/vertical-signage/mockup-prompt";
import type { MockupGenerationCommand } from "../../../../../src/lib/projects/mockup-generation-client";

import {
  DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
  type MockupCompositionPreferences,
} from "../../mockup-composition-preferences";
import {
  LIGHTING_OPTIONS,
  MATERIAL_OPTIONS,
  MOUNT_OPTIONS,
  SIGN_TYPE_OPTIONS,
} from "../../project-mockup-composition";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function option<T extends string>(value: unknown, choices: readonly T[]): T {
  const selected = choices.find((choice) => choice === value);
  if (!selected) throw new Error("MOCKUP_SPEC_INVALID");
  return selected;
}

function partColor(source: unknown, value: unknown): MockupColor {
  if (source === "ARTWORK") return { source: "ARTWORK" };
  if (
    source === "CUSTOM" &&
    typeof value === "string" &&
    /^#[0-9a-f]{6}$/i.test(value)
  ) {
    return { source: "CUSTOM", srgb: value.toUpperCase() };
  }
  throw new Error("MOCKUP_COLOR_INVALID");
}

export function generationSpecFromPreferences(
  value: unknown,
): MockupPromptSpec {
  const candidate = {
    ...DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
    ...record(value),
  } as MockupCompositionPreferences;
  const mounting = option(candidate.mount, MOUNT_OPTIONS);
  if (mounting === "Backer Mount") {
    // The current Composition card has no way to choose a backer color.
    throw new Error("MOCKUP_BACKER_SPEC_REQUIRED");
  }
  const selectedLighting = option(candidate.lighting, LIGHTING_OPTIONS);
  const illuminated =
    candidate.ledEnabled && selectedLighting !== "Non-illuminated";
  return {
    signType: option(candidate.signType, SIGN_TYPE_OPTIONS),
    fabrication: "Fabricate only the selected sign construction",
    material: option(candidate.material, MATERIAL_OPTIONS),
    mounting,
    lighting: illuminated ? selectedLighting : "Non-illuminated",
    face: {
      enabled: candidate.faceEnabled === true,
      color: partColor(candidate.faceSource, candidate.faceColor),
    },
    return: {
      enabled: candidate.returnEnabled === true,
      color: partColor(candidate.returnSource, candidate.returnColor),
    },
    led: {
      enabled: illuminated,
      color: partColor(candidate.ledSource, candidate.ledColor),
    },
    backer: { enabled: false },
  };
}

export function generationPlacementForArtwork(
  savedPlacements: unknown,
  artworkId: string,
): MockupPromptPlacement {
  const saved = record(record(savedPlacements)[artworkId]);
  const x = saved.x ?? 0.5;
  const y = saved.y ?? 0.35;
  const width = saved.width ?? 0.62;
  if (
    typeof x !== "number" ||
    !Number.isFinite(x) ||
    x < 0 ||
    x > 1 ||
    typeof y !== "number" ||
    !Number.isFinite(y) ||
    y < 0 ||
    y > 1 ||
    typeof width !== "number" ||
    !Number.isFinite(width) ||
    width < 0.01 ||
    width > 0.9
  ) {
    throw new Error("MOCKUP_PLACEMENT_INVALID");
  }
  return { centerX: x, centerY: y, widthRatio: width, rotationDegrees: 0 };
}

export function artworkPlacementFromSavedGeneration(
  placement: MockupPromptPlacement | null | undefined,
): Readonly<{ x: number; y: number; width: number }> | null {
  return placement
    ? {
        x: placement.centerX,
        y: placement.centerY,
        width: placement.widthRatio,
      }
    : null;
}

export async function generationIdempotencyKey(
  draft: Omit<MockupGenerationCommand, "idempotencyKey">,
  prompts?: Readonly<{ dayPrompt: string; nightPrompt: string | null }>,
): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("MOCKUP_IDEMPOTENCY_UNAVAILABLE");
  }
  const promptSet = prompts ?? {
    dayPrompt: buildMockupPrompt(draft.spec, draft.placement, "DAY").text,
    nightPrompt: draft.nightView
      ? buildMockupPrompt(draft.spec, draft.placement, "NIGHT").text
      : null,
  };
  const frozenInput = JSON.stringify({
    projectId: draft.projectId,
    signId: draft.signId,
    photoVersionId: draft.photoVersionId,
    cleanupVersionId: draft.cleanupVersionId,
    artworkVersionId: draft.artworkVersionId,
    spec: draft.spec,
    placement: draft.placement,
    nightView: draft.nightView,
    prompts: promptSet,
  });
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(frozenInput),
  );
  return `mockup-${Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("")}`;
}

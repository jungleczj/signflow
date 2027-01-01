import {
  validFilm,
  validSupport,
} from "@signflow/vertical-signage/mockup-text-composition";
import {
  buildMockupPrompt,
  type MockupPromptPlacement,
  type MockupPromptSpec,
  MockupColor,
} from "@signflow/vertical-signage/mockup-prompt";
import type {
  MockupGenerationCommand,
  MockupGenerationJob,
} from "../../../../../src/lib/projects/mockup-generation-client";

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

export function generationNightViewForPhoto(
  value: unknown,
  savedNightUrl?: string | null,
): boolean {
  const candidate = record(value).nightView;
  return typeof candidate === "boolean"
    ? candidate
    : Boolean(savedNightUrl) ||
        DEFAULT_MOCKUP_COMPOSITION_PREFERENCES.nightView;
}

export function savedGenerationPreviewMode(
  nightImageAvailable: boolean,
  savedNightView: boolean | undefined,
): "DAY" | "NIGHT" {
  return nightImageAvailable && savedNightView === true ? "NIGHT" : "DAY";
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
  const support = validSupport(candidate.support, candidate.signType, mounting)
    ? candidate.support
    : undefined;
  const selectedMaterial = option(candidate.material, MATERIAL_OPTIONS);
  const supplied = record(value);
  const selectedLighting = option(candidate.lighting, LIGHTING_OPTIONS);
  const illuminated =
    candidate.ledEnabled && selectedLighting !== "Non-illuminated";
  return {
    signType: option(candidate.signType, SIGN_TYPE_OPTIONS),
    ...(support ? { support } : {}),
    ...(validFilm(candidate.film, candidate.signType)
      ? { film: candidate.film }
      : {}),
    fabrication: "Fabricate only the selected sign construction",
    material: selectedMaterial,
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
    backer:
      mounting === "Backer Mount"
        ? {
            enabled: true,
            material: selectedMaterial,
            color: support
              ? partColor("CUSTOM", support.color)
              : partColor(
                  supplied.backerSource ?? "ARTWORK",
                  supplied.backerColor ?? "#FFFFFF",
                ),
          }
        : { enabled: false },
  };
}

function preferenceColor(
  color: MockupPromptSpec["face"]["color"],
  fallback: string,
): string {
  return color.source === "CUSTOM" ? color.srgb : fallback;
}

/** Restores the Composition fields from the immutable input snapshot of a job. */
export function compositionPreferencesFromSavedGeneration(
  spec: MockupPromptSpec,
  nightView: boolean,
): MockupCompositionPreferences {
  return {
    ...DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
    signType: spec.signType,
    ...(spec.support ? { support: spec.support } : {}),
    ...(spec.film ? { film: spec.film } : {}),
    lighting: spec.lighting,
    mount: spec.mounting,
    material: spec.material,
    faceEnabled: spec.face.enabled,
    faceSource: spec.face.color.source,
    faceColor: preferenceColor(
      spec.face.color,
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES.faceColor,
    ),
    returnEnabled: spec.return.enabled,
    returnSource: spec.return.color.source,
    returnColor: preferenceColor(
      spec.return.color,
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES.returnColor,
    ),
    ledEnabled: spec.led.enabled,
    ledSource: spec.led.color.source,
    ledColor: preferenceColor(
      spec.led.color,
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES.ledColor,
    ),
    nightView,
  };
}

export function generationPlacementForArtwork(
  savedPlacements: unknown,
  artworkId: string,
  rendered?: Pick<
    MockupGenerationJob,
    "cardElements" | "cardTextLines" | "spec" | "artworkVersionId" | "placement"
  > | null,
): MockupPromptPlacement {
  // Hidden layers have no editable frame. Their browser entry can be an
  // auto-created placeholder, even when this photo already has a saved render.
  if (rendered) {
    const text = artworkId.startsWith("text-line:");
    const id = text ? artworkId.slice("text-line:".length) : artworkId;
    const layer = rendered.cardElements?.find(
      (item) => item.kind === (text ? "text" : "artwork") && item.id === id,
    );
    const composition = rendered.spec?.composition;
    const archived =
      layer?.placement ??
      (text
        ? (rendered.cardTextLines?.find((line) => line.id === id)?.placement ??
          composition?.textLines.find((line) => line.id === id)?.placement)
        : composition?.artworkElements.find(
            (element) => element.artworkVersionId === id,
          )?.placement);
    if (archived) return archived;
    // A composition's outer frame and a cropped face are not layer placements.
    if (
      !text &&
      !composition &&
      rendered.artworkVersionId === id &&
      (!rendered.cardElements?.length || layer) &&
      rendered.placement
    )
      return rendered.placement;
  }
  const saved = record(record(savedPlacements)[artworkId]);
  const x = saved.x ?? 0.5;
  const y = saved.y ?? 0.35;
  const width = saved.width ?? 0.62;
  const heightRatio = saved.heightRatio;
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
    width > 0.9 ||
    (heightRatio !== undefined &&
      (typeof heightRatio !== "number" ||
        !Number.isFinite(heightRatio) ||
        heightRatio <= 0 ||
        heightRatio > 1))
  ) {
    throw new Error("MOCKUP_PLACEMENT_INVALID");
  }
  return {
    centerX: x,
    centerY: y,
    widthRatio: width,
    ...(heightRatio === undefined ? {} : { heightRatio }),
    rotationDegrees: 0,
  };
}

export function artworkPlacementFromSavedGeneration(
  placement: MockupPromptPlacement | null | undefined,
): Readonly<{ x: number; y: number; width: number; heightRatio?: number }> | null {
  return placement
    ? {
        x: placement.centerX,
        y: placement.centerY,
        width: placement.widthRatio,
        ...(placement.heightRatio === undefined ? {} : {heightRatio: placement.heightRatio}),
      }
    : null;
}

export async function generationIdempotencyKey(
  draft: Omit<MockupGenerationCommand, "idempotencyKey">,
  prompts?: Readonly<{ dayPrompt: string; nightPrompt: string | null }>,
  attemptId?: string,
): Promise<string> {
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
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
    ...(draft.cardUpdate ? { cardUpdate: draft.cardUpdate } : {}),
    prompts: promptSet,
  });
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(frozenInput),
  );
  // Preserve retries of one request while giving each explicit Generate click
  // its own key, so a terminal failure cannot replay forever.
  const attemptBytes = attemptId
    ? undefined
    : globalThis.crypto.getRandomValues(new Uint8Array(16));
  const attemptSuffix =
    attemptId ??
    Array.from(attemptBytes ?? [], (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  if (!/^[A-Za-z0-9._:-]{1,56}$/.test(attemptSuffix)) {
    throw new Error("MOCKUP_IDEMPOTENCY_UNAVAILABLE");
  }
  const inputHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `mockup-${inputHash}-${attemptSuffix}`;
}

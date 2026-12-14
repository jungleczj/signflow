import "server-only";

import sharp from "sharp";
import type {
  MockupPromptPlacement,
  MockupTextComposition,
} from "@signflow/vertical-signage";
import {
  makeSignRegionInputs,
  type NormalizedSignBounds,
  type SignRegion,
} from "./mockup-sign-region";

export type SignRegionImage = Readonly<{
  bytes: Uint8Array;
  mimeType: "image/png";
}>;

const MAX_PIXELS = 40_000_000;
const CHANGE_THRESHOLD = 12;

async function crop(
  bytes: Uint8Array,
  sourceWidth: number,
  sourceHeight: number,
  region: SignRegion,
): Promise<SignRegionImage> {
  const metadata = await sharp(bytes, {
    failOn: "error",
    limitInputPixels: MAX_PIXELS,
  }).metadata();
  if (metadata.width !== sourceWidth || metadata.height !== sourceHeight)
    throw new Error("MOCKUP_SIGN_REGION_DIMENSIONS_INVALID");
  return {
    bytes: new Uint8Array(await sharp(bytes).extract(region).png().toBuffer()),
    mimeType: "image/png",
  };
}

/** The four references use exactly the same pixel crop, so the paired sign cannot drift. */
export async function prepareNightSourceSignRegion(
  input: Readonly<{
    sourceWidth: number;
    sourceHeight: number;
    bounds: NormalizedSignBounds;
    nightBase: Uint8Array;
    dayScene: Uint8Array;
    nightPlacementReference: Uint8Array;
    dayPlacementReference: Uint8Array;
  }>,
): Promise<
  Readonly<{
    region: SignRegion;
    nightBase: SignRegionImage;
    dayScene: SignRegionImage;
    nightPlacementReference: SignRegionImage;
    dayPlacementReference: SignRegionImage;
  }>
> {
  const prepared = await makeSignRegionInputs({
    sourceWidth: input.sourceWidth,
    sourceHeight: input.sourceHeight,
    bounds: input.bounds,
    cleanPlate: input.nightBase,
    dayScene: input.dayScene,
  });
  const [nightPlacementReference, dayPlacementReference] = await Promise.all([
    crop(
      input.nightPlacementReference,
      input.sourceWidth,
      input.sourceHeight,
      prepared.region,
    ),
    input.dayPlacementReference === input.nightPlacementReference
      ? null
      : crop(
          input.dayPlacementReference,
          input.sourceWidth,
          input.sourceHeight,
          prepared.region,
        ),
  ]);
  return {
    region: prepared.region,
    nightBase: prepared.cleanPlate,
    dayScene: prepared.dayScene,
    nightPlacementReference,
    dayPlacementReference: dayPlacementReference ?? {
      ...nightPlacementReference,
      bytes: nightPlacementReference.bytes.slice(),
    },
  };
}

/** Prepare only the original NIGHT crop; DAY relighting can run independently. */
export async function prepareNightOnlySignRegion(
  input: Readonly<{
    sourceWidth: number;
    sourceHeight: number;
    bounds: NormalizedSignBounds;
    nightBase: Uint8Array;
    nightPlacementReference: Uint8Array;
  }>,
): Promise<
  Readonly<{
    region: SignRegion;
    nightBase: SignRegionImage;
    nightPlacementReference: SignRegionImage;
  }>
> {
  const prepared = await makeSignRegionInputs({
    sourceWidth: input.sourceWidth,
    sourceHeight: input.sourceHeight,
    bounds: input.bounds,
    cleanPlate: input.nightBase,
    dayScene: input.nightBase,
  });
  const nightPlacementReference = await crop(
    input.nightPlacementReference,
    input.sourceWidth,
    input.sourceHeight,
    prepared.region,
  );
  return {
    region: prepared.region,
    nightBase: prepared.cleanPlate,
    nightPlacementReference,
  };
}

/** Convert full-photo normalized placement to the exact local crop coordinates. */
export function placementInSignRegion(
  placement: MockupPromptPlacement,
  sourceWidth: number,
  sourceHeight: number,
  region: SignRegion,
): MockupPromptPlacement {
  if (
    !Number.isSafeInteger(sourceWidth) ||
    !Number.isSafeInteger(sourceHeight) ||
    sourceWidth < 1 ||
    sourceHeight < 1 ||
    !Number.isSafeInteger(region.left) ||
    !Number.isSafeInteger(region.top) ||
    !Number.isSafeInteger(region.width) ||
    !Number.isSafeInteger(region.height) ||
    region.left < 0 ||
    region.top < 0 ||
    region.width < 1 ||
    region.height < 1 ||
    region.left + region.width > sourceWidth ||
    region.top + region.height > sourceHeight ||
    !Number.isFinite(placement.centerX) ||
    !Number.isFinite(placement.centerY) ||
    !Number.isFinite(placement.widthRatio) ||
    (placement.heightRatio !== undefined &&
      !Number.isFinite(placement.heightRatio))
  )
    throw new Error("MOCKUP_SIGN_REGION_PLACEMENT_INVALID");
  const local: MockupPromptPlacement = {
    centerX: (placement.centerX * sourceWidth - region.left) / region.width,
    centerY: (placement.centerY * sourceHeight - region.top) / region.height,
    widthRatio: (placement.widthRatio * sourceWidth) / region.width,
    ...(placement.heightRatio === undefined
      ? {}
      : {
          heightRatio: (placement.heightRatio * sourceHeight) / region.height,
        }),
    rotationDegrees: placement.rotationDegrees,
  };
  if (
    local.centerX < 0 ||
    local.centerX > 1 ||
    local.centerY < 0 ||
    local.centerY > 1 ||
    local.widthRatio <= 0 ||
    local.widthRatio > 1 ||
    (local.heightRatio !== undefined &&
      (local.heightRatio <= 0 || local.heightRatio > 1))
  )
    throw new Error("MOCKUP_SIGN_REGION_PLACEMENT_INVALID");
  return local;
}

/** Keep the saved prompt's refinement and component colors while replacing only its placement line. */
export function promptForLocalSignRegion(
  fullPrompt: string,
  placement: MockupPromptPlacement,
  sourceWidth: number,
  sourceHeight: number,
  region: SignRegion,
  mode: "DAY" | "NIGHT",
): string {
  const local = placementInSignRegion(
    placement,
    sourceWidth,
    sourceHeight,
    region,
  );
  const placementLine = `- Placement center: (${local.centerX}, ${local.centerY}) normalized. Width: ${local.widthRatio} of image width.${local.heightRatio === undefined ? " Preserve the exact uploaded artwork proportions before wall projection; derive height from the exact ARTWORK aspect ratio and confirmed width." : ` Height: ${local.heightRatio} of image height.`} Rotation: ${local.rotationDegrees} degrees. Follow PLACEMENT_REFERENCE for location and confirmed front-face footprint; derive wall perspective from CLEAN_PLATE and do not guess physical dimensions.`;
  const placementPattern = /^- Placement center: .*$/m;
  if (!placementPattern.test(fullPrompt))
    throw new Error("MOCKUP_SIGN_REGION_PROMPT_INVALID");
  const stageRule =
    mode === "DAY"
      ? "LOCAL DAY STAGE: CLEAN_PLATE is the supplied daylight crop. Do not reclassify or relight it. Replace only the target sign at PLACEMENT_REFERENCE, keeping all other daylight pixels and structures fixed. Make the sign photorealistic and unlit."
      : "LOCAL NIGHT STAGE: CLEAN_PLATE is the original NIGHT crop. Preserve its ambient exposure, surrounding practical lights and reflections. Replace the old target sign at PLACEMENT_REFERENCE, or add the sign if none exists. CURRENT_RENDER is the paired generated DAY sign crop: keep its geometry, depth, selected Face and Return colors and placement, then render the specified LED illumination with smooth near-to-far falloff. If the sign has no backer, preserve the visible wall between individual glyphs: no rectangular black patch, dark panel or uniform shadow behind the lettering. Illuminate every artwork element selected for lighting, including the bottom small text; it is part of the sign. Do not paste daylight sign pixels into the NIGHT output.";
  const localized = fullPrompt
    .replace(placementPattern, placementLine)
    .replace(
      /^TASK: Create one photorealistic full-frame sign mockup from the supplied images\.$/m,
      "TASK: Create one photorealistic local sign-region mockup from the supplied images.",
    )
    .replace(/^DAY OUTPUT PRIORITY: .*$/m, mode === "DAY" ? stageRule : "")
    .replace(/^NIGHT OUTPUT PRIORITY: .*$/m, mode === "NIGHT" ? stageRule : "");
  return `${localized}\nThe supplied CLEAN_PLATE and PLACEMENT_REFERENCE cover only one bounded local crop. Return one image matching that crop. Do not generate or change the full building.`;
}

function rewritePromptLines(
  prompt: string,
  replacements: Readonly<Record<string, string | null>>,
): string {
  const seen = new Set<string>();
  const lines = prompt.split("\n").flatMap((line) => {
    const key = Object.keys(replacements).find((prefix) =>
      line.startsWith(prefix),
    );
    if (!key) return [line];
    if (seen.has(key)) throw new Error("MOCKUP_SIGN_REGION_PROMPT_INVALID");
    seen.add(key);
    const replacement = replacements[key];
    return replacement === null ? [] : [replacement!];
  });
  if (seen.size !== Object.keys(replacements).length)
    throw new Error("MOCKUP_SIGN_REGION_PROMPT_INVALID");
  return lines.join("\n");
}

type CompositionCropStage =
  | "DAY"
  | "DAY_FROM_NIGHT"
  | "INDEPENDENT_NIGHT"
  | "CONTROLLED_NIGHT"
  | "PAIRED_NIGHT";

/** Rebase the frozen element placements onto the crop supplied to the model. */
export function promptForLocalComposition(
  fullPrompt: string,
  composition: MockupTextComposition,
  sourceWidth: number,
  sourceHeight: number,
  region: SignRegion,
  stage: CompositionCropStage,
): string {
  const elementPlacements = new Map<string, MockupPromptPlacement>([
    ...composition.textLines.map(
      (line, i) => [`text-${i + 1}`, line.placement] as const,
    ),
    ...composition.artworkElements.map(
      (artwork, i) => [`artwork-${i + 1}`, artwork.placement] as const,
    ),
  ]);
  const elements = fullPrompt.split("\n").map((line) => {
    if (!line.startsWith("ELEMENT kind=")) return line;
    const match =
      /^(ELEMENT kind=(?:TEXT|ARTWORK) id=((?:text|artwork)-\d+) index=\d+; bounds=\([^)]*\); )photoPlacement=\([^)]*\)\.$/.exec(
        line,
      );
    const placement = match && elementPlacements.get(match[2]!);
    if (!match || !placement)
      throw new Error("MOCKUP_SIGN_REGION_PROMPT_INVALID");
    elementPlacements.delete(match[2]!);
    const local = placementInSignRegion(
      placement,
      sourceWidth,
      sourceHeight,
      region,
    );
    return `${match[1]}photoPlacement=(${local.centerX},${local.centerY},${local.widthRatio},${local.heightRatio ?? "derive-from-frozen-contours"},${local.rotationDegrees}deg).`;
  });
  if (elementPlacements.size)
    throw new Error("MOCKUP_SIGN_REGION_PROMPT_INVALID");

  const day = stage === "DAY" || stage === "DAY_FROM_NIGHT";
  const source = day
    ? "CLEAN_PLATE is the supplied daylight crop. Preserve its daylight and keep practical lights off."
    : stage === "CONTROLLED_NIGHT"
      ? "CLEAN_PLATE is the supplied crop of the already darkened night scene. Preserve its exposure and surrounding fixtures."
      : "CLEAN_PLATE is the original nighttime crop. Preserve its night exposure, practical lights and reflections.";
  const paired =
    stage === "DAY_FROM_NIGHT"
      ? "CURRENT_RENDER is this job's NIGHT sign crop. Use only its installed geometry, depth, contact and material assignments. Do not transfer night exposure, emission or shadows."
      : stage === "PAIRED_NIGHT" || stage === "CONTROLLED_NIGHT"
        ? "CURRENT_RENDER is this job's DAY sign crop. Match installed geometry, depth, mounting contact and material assignments without copying daylight pixels."
        : "CURRENT_RENDER IS NOT SUPPLIED. Install each sign independently from the frozen ARTWORK and PLACEMENT_REFERENCE.";
  const lighting = day
    ? "Keep all sign LEDs off with no emission, halo or spill. Render the selected materials and contact shadows in the supplied daylight."
    : "Use each element's selected illumination and LED hue. Keep non-illuminated elements unlit. Illuminate all selected artwork contours, including bottom small text; it is part of the sign and must not disappear into the night wall. Keep Halo faces opaque and passive, with reflected wall light strongest near the emitting surfaces and fading naturally with distance. For no-backer channel letters, preserve the wall between every glyph: no rectangular black patch, dark panel or uniform shadow behind the lettering. Preserve texture and avoid a uniform luminous outline.";
  const localized = rewritePromptLines(elements.join("\n"), {
    "TASK:":
      "TASK: Create one photorealistic installed-sign composition inside the supplied local crop.",
    "INPUTS:": `INPUTS: ${source} ARTWORK is the exact frozen compound reference. PLACEMENT_REFERENCE fixes each element's confirmed wall region and front-face footprint before wall projection. Element photoPlacement is normalized to this crop. ${paired}`,
    "2D/DAY/NIGHT REGISTRATION:":
      "2D/DAY/NIGHT REGISTRATION: PLACEMENT_REFERENCE is a flat crop-relative guide for the confirmed front-face width, height, location and proportions before wall-plane projection, not a perspective-correct silhouette. Preserve each ARTWORK element, its exact original outline, corner radii, colors, opaque regions, transparent cutouts, glyph spacing and confirmed wall region while projecting the sign through the visible local wall plane and facade vanishing directions. On an oblique wall, foreshorten the sign and align its baseline, returns and mounting contacts to that same wall; do not copy the flat guide shape pixel for pixel. Keep the resulting projected geometry identical between DAY and NIGHT. Never enlarge, shrink or redraw the confirmed face; only original alpha-transparent areas are cutouts. Preserve inventory, material colors and depth; remove placement guide marks.",
    [day ? "DAY VIEW:" : "NIGHT VIEW:"]:
      `${day ? "DAY VIEW:" : "NIGHT VIEW:"} ${lighting}`,
    "ENVIRONMENT IDENTITY AND PRESERVATION:":
      "ENVIRONMENT IDENTITY AND PRESERVATION: Replace the old sign only within the selected target when present. Keep unrelated signs, protected architecture, fixtures, objects, camera, framing and environment exposure fixed. Restrict changes to the installed sign and its physically affected nearby light and shadow.",
    "OUTPUT:":
      "OUTPUT: Return one image matching the supplied CLEAN_PLATE crop. Include no labels, guides, masks, measurements or watermark.",
  });
  return `${localized}\nLOCAL ${day ? "DAY" : "NIGHT"} STAGE: ${source} Do not reclassify or relight the crop.`;
}

/** A DAY upload uses a deterministic dark base, then a bounded sign edit. */
export function promptForControlledNightSignRegion(
  fullPrompt: string,
  placement: MockupPromptPlacement,
  sourceWidth: number,
  sourceHeight: number,
  region: SignRegion,
): string {
  const localized = promptForLocalSignRegion(
    fullPrompt,
    placement,
    sourceWidth,
    sourceHeight,
    region,
    "NIGHT",
  );
  return rewritePromptLines(localized, {
    "SOURCE SCENE — AUTO:":
      "SOURCE_SCENE_LABEL: DAY. The original upload was classified DAY. CLEAN_PLATE is a derived, already darkened NIGHT environment crop, not the original DAY exposure. Preserve this supplied night environment; do not reclassify it or relight the full scene.",
    "LOCAL NIGHT STAGE:":
      "LOCAL NIGHT STAGE: CLEAN_PLATE already has the requested dark NIGHT exposure. Keep its wall texture, architectural edges and surrounding exposure. CURRENT_RENDER is the paired DAY sign crop: use it only for matching geometry, mounting contact, depth, placement and selected material assignments. Follow the selected illumination on this dark base, including all bottom small text; when illumination is none, keep LED emission and wall glow OFF. No rectangular black patch or panel behind no-backer letters. Do not paste the bright DAY pixels.",
    "NIGHT VIEW:":
      "NIGHT VIEW: Preserve the supplied dark environment and physical fixtures. Follow the - Illumination specification exactly: when lighting is disabled or Non-illuminated, keep the whole sign unlit with no emission, halo or wall spill; otherwise render only the selected Front-lit, Halo or Combination construction using its specified LED color. Every selected artwork contour must illuminate, including bottom small text. For Halo only, keep opaque faces non-emissive. Seat the sign rear against the mounting plane with narrow contact occlusion; use bounded wall reflections strongest near the emitter, smoothly fading with distance. Preserve wall texture through the reflected light. No uniform neon outline, detached shadow, luminous ribbon, light painted over the face, or rectangular black backdrop behind a no-backer sign. Keep the same silhouette, perspective, depth and position as CURRENT_RENDER. Do not repaint the environment outside the sign and nearby reflected light.",
  });
}

/** Generate NIGHT first from the original photo; no DAY render is available. */
export function promptForIndependentNightSignRegion(
  fullPrompt: string,
  placement: MockupPromptPlacement,
  sourceWidth: number,
  sourceHeight: number,
  region: SignRegion,
): string {
  const localized = promptForLocalSignRegion(
    fullPrompt,
    placement,
    sourceWidth,
    sourceHeight,
    region,
    "NIGHT",
  );
  const wallLine = localized
    .split("\n")
    .find((line) => line.startsWith("NIGHT WALL INSTALLATION:"));
  return rewritePromptLines(localized, {
    "INPUTS:":
      "INPUTS: CLEAN_PLATE is the original NIGHT photo crop and the only environment base. ARTWORK fixes the exact logo and glyph shapes. PLACEMENT_REFERENCE fixes the sign location, footprint and orientation. Replace the old sign in that target when present, or add one when absent. Preserve unrelated signs and objects. CURRENT_RENDER IS NOT SUPPLIED; create the 3D sign independently from ARTWORK, PLACEMENT_REFERENCE and the selected fabrication and colors.",
    "SOURCE SCENE — AUTO:":
      "SOURCE SCENE: The original uploaded photograph was classified NIGHT. CLEAN_PLATE is its NIGHT crop. Preserve the surrounding night exposure, practical lights and reflections; do not reclassify this crop or relight the environment.",
    "2D/DAY/NIGHT REGISTRATION — HARD REQUIREMENT:":
      "2D SIGN REGISTRATION — HARD REQUIREMENT: PLACEMENT_REFERENCE fixes the confirmed wall region, exact front-face size and proportions before wall-plane projection, not an already projected silhouette. Preserve ARTWORK glyph identity, original outline, corner radii, opaque regions, transparent cutouts and spacing without enlargement or shrinkage while projecting the complete sign onto the same local wall plane and facade vanishing directions as CLEAN_PLATE. On an oblique wall, allow the necessary foreshortening and converging baseline; do not copy the flat guide pixel for pixel. Keep fabricated returns and mounting depth attached along the wall normal. If CURRENT_RENDER is supplied, match its already projected front-face silhouette exactly between DAY and NIGHT. Do not invent a second sign or alter unrelated building geometry.",
    "NIGHT PAIRED INPUT — HARD REQUIREMENT:": null,
    "NIGHT VIEW:":
      "NIGHT VIEW: Build one physically attached sign from ARTWORK in the intended PLACEMENT_REFERENCE wall region, projecting its face, returns and mounts along the local facade perspective rather than copying the flat guide silhouette. Preserve the original NIGHT exposure, ambient hue, nearby practical lights, windows, reflections and shadows. Replace only the old target sign and its directly caused light. When the selected specification enables LED lighting, illuminate every selected contour, including all bottom small text; make each emitter brightest at the sign, then fade smoothly through near and middle zones into the far environment. Match nearby practical lights without overpowering them. Use the selected LED hue for emitted light, never as a replacement for the selected Face or Return material colors. Start the glow at the actual emitting surfaces, not at the crop border or a rectangular backdrop; no black wall patch behind no-backer letters, uniform bright wall, concentric brightness steps or abrupt halo cutoff. Otherwise keep the sign unlit. Do not move windows, doors, lamps or other non-target objects.",
    ...(wallLine
      ? {
          "NIGHT WALL INSTALLATION:": wallLine
            .replace(
              "Night is a relighting of the same installed sign, never a new placement.",
              "Build the installed NIGHT sign independently from ARTWORK and PLACEMENT_REFERENCE.",
            )
            .replace(
              "Preserve the same wall-relative footprint and foreshortening as DAY.",
              "Use the confirmed front-face footprint fixed by PLACEMENT_REFERENCE without enlargement or shrinkage, then derive foreshortening from the CLEAN_PLATE wall plane and vanishing directions.",
            ),
        }
      : {}),
    "ENVIRONMENT IDENTITY — HARD REQUIREMENT:":
      "ENVIRONMENT IDENTITY — HARD REQUIREMENT: Preserve CLEAN_PLATE's original NIGHT camera, framing, wall, doors, windows, fixtures, unrelated signs and surrounding light sources. Remove only the target's old sign hardware and its directly caused light or shadow. Add the new 3D sign at PLACEMENT_REFERENCE and its local, smoothly fading light. No changes outside this bounded crop.",
    "OUTPUT:":
      "OUTPUT: Return one edited image at the CLEAN_PLATE crop aspect ratio. Include no labels, measurements, masks, handles, captions or watermark.",
    "LOCAL NIGHT STAGE:":
      "LOCAL NIGHT STAGE: No paired render is available. Replace only the target sign in this bounded NIGHT crop. Preserve ambient night light. Render the specified 3D construction and selected Face, Return and LED colors, with smooth local near-to-far emission when illuminated.",
  });
}

/** Generate DAY after NIGHT; the NIGHT crop fixes sign geometry, not daylight. */
export function promptForDayFromNightSignRegion(
  fullPrompt: string,
  placement: MockupPromptPlacement,
  sourceWidth: number,
  sourceHeight: number,
  region: SignRegion,
): string {
  const localized = promptForLocalSignRegion(
    fullPrompt,
    placement,
    sourceWidth,
    sourceHeight,
    region,
    "DAY",
  );
  return rewritePromptLines(localized, {
    "INPUTS:":
      "INPUTS: CLEAN_PLATE is the accepted DAY scene crop and the only environment base. ARTWORK fixes the exact logo and glyphs. PLACEMENT_REFERENCE fixes the sign footprint. CURRENT_RENDER is the NIGHT sign crop generated earlier in this same job: use it only for the new sign's shape, perspective, depth, placement, construction and selected Face/Return material colors. Never copy its night sky, exposure, lit windows, existing practical lights, LED emission, glow or shadows into DAY.",
    "SOURCE SCENE — AUTO:":
      "SOURCE SCENE: The uploaded original was classified NIGHT, but CLEAN_PLATE has already been independently converted to an accepted DAY scene. Do not reclassify or relight this crop. Its accepted daylight and existing scene lighting are authoritative; this sign-only stage must not change them.",
    "2D/DAY/NIGHT REGISTRATION — HARD REQUIREMENT:":
      "2D SIGN REGISTRATION — HARD REQUIREMENT: CURRENT_RENDER fixes the NIGHT sign's already wall-projected front-face silhouette, center, bounds, baseline, glyph positions, perspective, fabrication and material-color assignments; match it exactly in DAY. PLACEMENT_REFERENCE fixes the confirmed wall region and front-face width, height and proportions before projection; never resize the confirmed face, and do not flatten the sign to its unprojected 2D guide. Preserve the local facade vanishing directions, foreshortening, wall-normal returns and mounting contacts. Do not move or redraw the sign between views. Keep LED emission and night light spill switched off in DAY.",
    "DAY VIEW:":
      "DAY VIEW: Integrate the same 3D sign into the natural daylight CLEAN_PLATE. Preserve the accepted daylight exposure, daytime wall and window lighting, existing practical fixtures and unchanged architecture. Use CURRENT_RENDER only for sign geometry, construction, selected material colors and placement. The LED system must be OFF: no emission, halo, colored spill or night reflection. Keep plausible daylight material shading and contact shadows.",
    "ENVIRONMENT IDENTITY — HARD REQUIREMENT:":
      "ENVIRONMENT IDENTITY — HARD REQUIREMENT: CLEAN_PLATE is the accepted DAY environment authority. Preserve its camera, framing, building, doors, windows, fixtures, unrelated signs, daylight exposure and existing scene lighting. Replace only the target old sign at PLACEMENT_REFERENCE. CURRENT_RENDER is the NIGHT sign geometry reference and must not relight any part of DAY.",
    "OUTPUT:":
      "OUTPUT: Return one edited image at the CLEAN_PLATE crop aspect ratio. Include no labels, measurements, masks, handles, captions or watermark.",
    "LOCAL DAY STAGE:":
      "LOCAL DAY STAGE: CLEAN_PLATE is the accepted daylight crop. CURRENT_RENDER is this job's NIGHT sign crop and only locks the new sign's 3D geometry, selected Face/Return colors and placement. Keep every background lighting detail exactly as supplied in this accepted daylight scene; render the new sign without LED emission or glow.",
  });
}

async function rgb(
  bytes: Uint8Array,
  width: number,
  height: number,
): Promise<Buffer> {
  const metadata = await sharp(bytes, {
    failOn: "error",
    limitInputPixels: MAX_PIXELS,
  }).metadata();
  if (metadata.width !== width || metadata.height !== height)
    throw new Error("MOCKUP_SIGN_REGION_DIMENSIONS_INVALID");
  return sharp(bytes).removeAlpha().raw().toBuffer();
}

type PixelBounds = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
  padding: number;
  solidPadding: number;
}>;

type SignEditBounds = NormalizedSignBounds | readonly NormalizedSignBounds[];

function nestedEditBounds(
  bounds: NormalizedSignBounds,
  sourceWidth: number,
  sourceHeight: number,
  region: SignRegion,
  preserveHaloWallLight = false,
  preserveMountingContact = false,
): PixelBounds {
  if (
    ![bounds.left, bounds.top, bounds.right, bounds.bottom].every(
      Number.isFinite,
    ) ||
    bounds.left < 0 ||
    bounds.top < 0 ||
    bounds.right > 1 ||
    bounds.bottom > 1 ||
    bounds.left >= bounds.right ||
    bounds.top >= bounds.bottom
  )
    throw new Error("MOCKUP_SIGN_EDIT_BOUNDS_INVALID");
  const left = Math.floor(bounds.left * sourceWidth) - region.left;
  const top = Math.floor(bounds.top * sourceHeight) - region.top;
  const right = Math.ceil(bounds.right * sourceWidth) - region.left;
  const bottom = Math.ceil(bounds.bottom * sourceHeight) - region.top;
  const minimumMargin = Math.min(
    left,
    top,
    region.width - right,
    region.height - bottom,
  );
  if (
    left < 0 ||
    top < 0 ||
    right > region.width ||
    bottom > region.height ||
    left >= right ||
    top >= bottom ||
    minimumMargin < 2
  )
    throw new Error("MOCKUP_SIGN_EDIT_BOUNDS_INVALID");
  // Reserve a ring for dimensional return, cast shadow and model spill. The
  // outermost ring fades to the original scene; the sign bbox stays opaque.
  const padding = Math.min(
    minimumMargin - 1,
    preserveHaloWallLight ? 64 : 32,
    Math.max(
      3,
      Math.round(
        Math.min(right - left, bottom - top) *
          (preserveHaloWallLight ? 0.6 : 0.14),
      ),
    ),
  );
  // DAY must retain the model's narrow return/contact band before blending.
  // Keep its existing outer cutoff so nearby architecture gains no edit area.
  const solidPadding = preserveHaloWallLight
    ? Math.min(padding / 3, Math.min(right - left, bottom - top) * 0.16)
    : preserveMountingContact
      ? Math.min(padding / 2, Math.min(right - left, bottom - top) * 0.16)
      : 0;
  return { left, top, right, bottom, padding, solidPadding };
}

function nestedWeight(x: number, y: number, edit: PixelBounds): number {
  const distance = Math.max(
    edit.left - x,
    x - edit.right + 1,
    edit.top - y,
    y - edit.bottom + 1,
    0,
  );
  if (distance <= edit.solidPadding) return 1;
  if (distance >= edit.padding) return 0;
  const progress =
    1 - (distance - edit.solidPadding) / (edit.padding - edit.solidPadding);
  return progress * progress * (3 - 2 * progress);
}

/** Compose one separately generated sign patch over its matching scene base. */
async function mergeGeneratedSignRegion(
  input: Readonly<{
    sourceWidth: number;
    sourceHeight: number;
    region: SignRegion;
    base: Uint8Array;
    localPatch: Uint8Array;
    editBounds?: SignEditBounds;
    preserveHaloWallLight?: boolean;
    preserveMountingContact?: boolean;
  }>,
): Promise<
  Readonly<{
    image: SignRegionImage;
    changedPixels: number;
  }>
> {
  const { sourceWidth: width, sourceHeight: height, region } = input;
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height > MAX_PIXELS ||
    !Number.isSafeInteger(region.left) ||
    !Number.isSafeInteger(region.top) ||
    !Number.isSafeInteger(region.width) ||
    !Number.isSafeInteger(region.height) ||
    region.left < 0 ||
    region.top < 0 ||
    region.width < 1 ||
    region.height < 1 ||
    region.left + region.width > width ||
    region.top + region.height > height
  )
    throw new Error("MOCKUP_SIGN_REGION_INVALID");
  const patchMetadata = await sharp(input.localPatch, {
    failOn: "error",
    limitInputPixels: MAX_PIXELS,
  }).metadata();
  if (!patchMetadata.width || !patchMetadata.height)
    throw new Error("MOCKUP_SIGN_PATCH_INVALID");
  if (
    Math.abs(
      patchMetadata.width /
        patchMetadata.height /
        (region.width / region.height) -
        1,
    ) > 0.007
  )
    throw new Error("MOCKUP_SIGN_PATCH_ASPECT_INVALID");
  const [full, patch] = await Promise.all([
    rgb(input.base, width, height),
    sharp(input.localPatch)
      .resize(region.width, region.height, { fit: "cover" })
      .removeAlpha()
      .raw()
      .toBuffer(),
  ]);
  const output = Buffer.from(full);
  const edits = input.editBounds
    ? ("left" in input.editBounds ? [input.editBounds] : input.editBounds).map(
        (bounds) =>
          nestedEditBounds(
            bounds,
            width,
            height,
            region,
            input.preserveHaloWallLight,
            input.preserveMountingContact,
          ),
      )
    : null;
  if (edits?.length === 0) throw new Error("MOCKUP_SIGN_EDIT_BOUNDS_INVALID");
  const border = Math.max(
    2,
    Math.min(12, Math.floor(Math.min(region.width, region.height) / 8)),
  );
  let changedPixels = 0;
  let targetChangedPixels = 0;
  for (let y = 0; y < region.height; y += 1) {
    for (let x = 0; x < region.width; x += 1) {
      const weight =
        edits?.reduce(
          (maximum, edit) => Math.max(maximum, nestedWeight(x, y, edit)),
          0,
        ) ?? 1;
      if (weight === 0) continue;
      const fullOffset = ((region.top + y) * width + region.left + x) * 3;
      const patchOffset = (y * region.width + x) * 3;
      const difference = Math.max(
        Math.abs(full[fullOffset]! - patch[patchOffset]!),
        Math.abs(full[fullOffset + 1]! - patch[patchOffset + 1]!),
        Math.abs(full[fullOffset + 2]! - patch[patchOffset + 2]!),
      );
      if (
        !edits &&
        difference >= CHANGE_THRESHOLD &&
        (x < border ||
          y < border ||
          x >= region.width - border ||
          y >= region.height - border)
      )
        throw new Error("MOCKUP_SIGN_PATCH_TOUCHES_REGION_EDGE");
      const withinTarget = edits?.some(
        (edit) =>
          x >= edit.left && x < edit.right && y >= edit.top && y < edit.bottom,
      );
      if (difference >= CHANGE_THRESHOLD) {
        changedPixels += 1;
        if (withinTarget) targetChangedPixels += 1;
      }
      if (
        edits ||
        (x >= border &&
          y >= border &&
          x < region.width - border &&
          y < region.height - border)
      ) {
        for (let channel = 0; channel < 3; channel += 1)
          output[fullOffset + channel] = Math.round(
            full[fullOffset + channel]! * (1 - weight) +
              patch[patchOffset + channel]! * weight,
          );
      }
    }
  }
  if (changedPixels === 0) throw new Error("MOCKUP_SIGN_PATCH_EMPTY");
  if (edits && targetChangedPixels === 0)
    throw new Error("MOCKUP_SIGN_PATCH_EMPTY");
  // A large sign can legitimately fill most of its crop. With explicit edit
  // bounds the blend already preserves all pixels outside the selected sign;
  // the area guard applies only to unbounded legacy patches.
  if (!edits && changedPixels / (region.width * region.height) > 0.65)
    throw new Error("MOCKUP_SIGN_PATCH_SPILLOVER");
  return {
    image: {
      bytes: new Uint8Array(
        await sharp(output, { raw: { width, height, channels: 3 } })
          .png()
          .toBuffer(),
      ),
      mimeType: "image/png",
    },
    changedPixels,
  };
}

/** Preserve accepted DAY scene outside ROI; reject boundary and large background edits. */
export async function mergeGeneratedDaySignRegion(
  input: Readonly<{
    sourceWidth: number;
    sourceHeight: number;
    region: SignRegion;
    dayScene: Uint8Array;
    localDayPatch: Uint8Array;
    editBounds?: SignEditBounds;
  }>,
): Promise<Readonly<{ day: SignRegionImage; changedPixels: number }>> {
  const result = await mergeGeneratedSignRegion({
    sourceWidth: input.sourceWidth,
    sourceHeight: input.sourceHeight,
    region: input.region,
    base: input.dayScene,
    localPatch: input.localDayPatch,
    editBounds: input.editBounds,
    preserveMountingContact: true,
  });
  return { day: result.image, changedPixels: result.changedPixels };
}

/**
 * Preserve original NIGHT scene outside ROI. A possibly retained old sign
 * requires review; `nightBaseSignFree` must be established from Cleanup.
 */
export async function mergeGeneratedNightSignRegion(
  input: Readonly<{
    sourceWidth: number;
    sourceHeight: number;
    region: SignRegion;
    nightBase: Uint8Array;
    localNightPatch: Uint8Array;
    nightBaseSignFree: boolean;
    editBounds?: SignEditBounds;
    preserveHaloWallLight?: boolean;
  }>,
): Promise<
  Readonly<{
    night: SignRegionImage;
    changedPixels: number;
    nightRequiresReview: boolean;
  }>
> {
  const result = await mergeGeneratedSignRegion({
    sourceWidth: input.sourceWidth,
    sourceHeight: input.sourceHeight,
    region: input.region,
    base: input.nightBase,
    localPatch: input.localNightPatch,
    editBounds: input.editBounds,
    preserveHaloWallLight: input.preserveHaloWallLight,
  });
  return {
    night: result.image,
    changedPixels: result.changedPixels,
    nightRequiresReview: !input.nightBaseSignFree,
  };
}

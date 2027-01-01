import { cabinetQuantities, type CabinetDraft } from "./mockup-cabinet";
import {
  isFlatSign,
  mockupTextLineSpec,
  validateArtworkSpec,
  validateMockupTextComposition,
  type MockupFilm,
  type MockupSupport,
  type MockupTextComposition,
} from "./mockup-text-composition";

export type MockupSignType =
  | "Channel Letters"
  | "Channel Shape (Beta)"
  | "Cabinet/Lightbox Sign"
  | "Dimensional Letters"
  | "Vinyl (Beta)"
  | "Monument Sign (Beta)"
  | "Pylon Sign (Beta)"
  | "Vehicle Wrap (Beta)"
  | "Window Graphics (Beta)"
  | "Wall Mural (Beta)"
  | "Banner (Beta)"
  | "Blade Sign (Beta)";

export type MockupColor =
  | Readonly<{ source: "ARTWORK" }>
  | Readonly<{ source: "CUSTOM"; srgb: string }>;

type FabricationPart = Readonly<{ enabled: boolean; color: MockupColor }>;

export type MockupPromptSpec = Readonly<{
  composition?: MockupTextComposition;
  cabinet?: CabinetDraft;
  film?: MockupFilm;
  support?: MockupSupport;
  signType: MockupSignType;
  fabrication: string;
  material: "Acrylic" | "Polycarbonate" | "Aluminum";
  mounting: "Flush Mount" | "Raceway Mount" | "Backer Mount";
  lighting: "Front-lit" | "Halo" | "Combination" | "Non-illuminated";
  face: FabricationPart;
  return: FabricationPart;
  led: FabricationPart;
  trim?: FabricationPart;
  backer:
    | Readonly<{ enabled: false }>
    | Readonly<{ enabled: true; material: string; color: MockupColor }>;
}>;

export type MockupPromptPlacement = Readonly<{
  centerX: number;
  centerY: number;
  widthRatio: number;
  /** Optional normalized photo-height bound. Omitted on legacy placements. */
  heightRatio?: number;
  rotationDegrees: number;
}>;

export type MockupRenderMode = "DAY" | "NIGHT";

export type BuiltMockupPrompt = Readonly<{
  text: string;
}>;

const SIGN_TYPE_RULES: Readonly<Record<MockupSignType, string>> = {
  "Channel Letters":
    "Build separate dimensional forms only for physically separated letters or logo pieces; show the specified face and return without inventing a surrounding cabinet.",
  "Channel Shape (Beta)":
    "Build the supplied independent dimensional logo shapes; retain their exact contours and negative spaces without adding letters or a cabinet.",
  "Cabinet/Lightbox Sign":
    "Build one fabricated cabinet with its selected face, frame and mounting; do not turn its graphics into separate channel letters.",
  "Dimensional Letters":
    "Build independent dimensional letters with plausible edge depth and contact shadow; do not add an unselected light box.",
  "Vinyl (Beta)":
    "Apply the artwork as a flat vinyl graphic to the selected surface; do not invent letter depth, returns or supports.",
  "Monument Sign (Beta)":
    "Build a freestanding monument sign only where the placement reference requests it; preserve its selected material and mounting.",
  "Pylon Sign (Beta)":
    "Build a pylon sign with a support structure only where the placement reference requests it; never invent extra pylons.",
  "Vehicle Wrap (Beta)":
    "Apply the artwork as a flat vehicle wrap following the existing body panels; do not invent a dimensional sign.",
  "Window Graphics (Beta)":
    "Apply the artwork as flat window graphics respecting the existing glass and reflections; do not block or reshape the window.",
  "Wall Mural (Beta)":
    "Apply the artwork as a flat wall mural following the existing wall plane and texture; do not invent physical depth.",
  "Banner (Beta)":
    "Build a flexible flat banner only in the specified footprint, with physically plausible material and attachment; do not turn it into a cabinet.",
  "Blade Sign (Beta)":
    "Build a projecting blade sign only where the placement reference requests it; keep the selected mounting and do not add another sign.",
};

const FLAT_SIZE_RULE =
  "The flat artwork is already sized to the user's independently confirmed width and height. Keep both dimensions exactly as shown in PLACEMENT_REFERENCE. Do not restore the original file proportions or add padding.";
const WALL_MOUNTED_DIMENSIONAL_TYPES = new Set<MockupSignType>([
  "Channel Letters",
  "Channel Shape (Beta)",
  "Cabinet/Lightbox Sign",
  "Dimensional Letters",
]);
const MATERIALS = new Set<MockupPromptSpec["material"]>([
  "Acrylic",
  "Polycarbonate",
  "Aluminum",
]);
const MOUNTINGS = new Set<MockupPromptSpec["mounting"]>([
  "Flush Mount",
  "Raceway Mount",
  "Backer Mount",
]);
const LIGHTING_MODES = new Set<MockupPromptSpec["lighting"]>([
  "Front-lit",
  "Halo",
  "Combination",
  "Non-illuminated",
]);
const LIGHTING_RULES: Readonly<
  Record<Exclude<MockupPromptSpec["lighting"], "Non-illuminated">, string>
> = {
  "Front-lit":
    "Build an illuminated front face using the selected LED color, with only physically plausible local spill; no rear halo.",
  Halo: "Build a rear halo using the selected LED color behind the letters or shapes; the front face stays unlit in its selected material color. The rear emission softly lights the receiving wall from behind the letter, never tracing a bright neon outline around its front or side edges. Keep the face, return, mounting contacts and their contact shadows legible through the glow. Produce the installed letters, their sidewalls, rear occlusion, shadows and reflected light as one integrated photographic render. The selected face is an opaque material, not self-emissive; shade it with the existing scene lights while keeping its selected material hue. The brightest Halo light belongs behind the sign on the receiving wall, never on the front face. Even a white face remains a passive reflective surface: give it the local night exposure, directional fixture reflections and visible material shading instead of flat clipped white. Do not copy the DAY face luminance into NIGHT. A colored return remains a shaded physical sidewall, never an emissive colored outline. The rear light must reveal the receiving wall's texture and reflectance and soften with distance from that surface; do not draw a uniform luminous ribbon around the artwork contour. Keep natural variation from letter depth, wall material, occlusion and nearby fixtures. The wall contact remains perceptible: preserve dark occlusion at rear edges and a small physically connected clearance, with wall bounce behind it. No large detached shadow, broad floating gap, glowing sidewall stroke or flat sticker silhouette.",
  Combination:
    "Build both effects: an illuminated front face and rear halo using the selected LED color, with controlled local spill.",
};
const MATERIAL_RULES: Readonly<Record<MockupPromptSpec["material"], string>> = {
  Acrylic:
    "Render an acrylic surface with smooth fabricated edges and plausible reflections; make it translucent only where the selected construction and illumination require it.",
  Polycarbonate:
    "Render a polycarbonate surface with smooth fabricated edges, plausible reflections and transmission only where the selected construction requires it.",
  Aluminum:
    "Render an opaque aluminum surface with appropriate metallic reflections and fabricated edges; never make the metal itself glow.",
};
const MOUNTING_RULES: Readonly<Record<MockupPromptSpec["mounting"], string>> = {
  "Flush Mount":
    "Attach the selected sign directly to the selected surface, without inventing a raceway or extra supports.",
  "Raceway Mount":
    "Add a raceway only beneath the specified sign, matched to the placement and wall perspective; do not add a separate backer panel.",
  "Backer Mount":
    "Attach the selected sign to the selected backer panel; do not add a raceway or another mounting structure.",
};
const NIGHT_WALL_MOUNTING_RULES: Readonly<
  Record<MockupPromptSpec["mounting"], string>
> = {
  "Flush Mount":
    "For Flush Mount, seat the rear mounting interface or short halo standoffs visibly against the wall; use only the minimal clearance needed for the selected construction. Show plausible anchor contacts and contact shadows; no continuous floating gap behind the sign.",
  "Raceway Mount":
    "For Raceway Mount, keep the raceway seated against and aligned to the wall plane, then attach the sign to that raceway; neither the raceway nor the sign may float independently.",
  "Backer Mount":
    "For Backer Mount, keep the selected backer seated against and aligned to the wall plane, then attach the sign to that backer; neither component may float independently.",
};

const ORIGINAL_FRONT_FACE_SHAPE =
  "ORIGINAL 2D FRONT-FACE SHAPE LOCK — NON-NEGOTIABLE: The ARTWORK is the exact frozen 2D design the user confirmed. Reproduce its front-face silhouette verbatim through wall-plane projection: identical contour, corner radii, edge curvature, proportions, aspect ratio, holes and cutouts. A rounded rectangle must stay a rounded rectangle with the same corner radius; never square off, straighten, round further, or otherwise redraw any edge. Never replace the confirmed face with a generic rectangle, cabinet, panel, frame or backer. Add 3D depth, returns and shadows BEHIND the intact face only. PLACEMENT_REFERENCE locks the confirmed front-face width, height, aspect ratio, position and proportions; keep that exact size and never scale the sign up or down for depth, shadows, perspective or composition. Preserving the confirmed 2D face shape and size outranks realism, style and any aesthetic improvement; a result that changes either is a failure.";

/** Applies to new generation, inherited refinement prompts and independent review. */
export const MOCKUP_ARTWORK_IDENTITY_LOCK =
  "CONFIRMED 2D ARTWORK IDENTITY — SOURCE ALPHA IS THE ONLY CUTOUT AUTHORITY: Preserve every front graphic's exact paths, size, color regions, outlines and relative positions, including all internal symbols, strokes, borders and filled areas, not only the outer sign boundary. Only regions actually transparent in the frozen ARTWORK represent empty space or cutouts. Opaque black, white and colored pixels are solid artwork, never removable background. Preserve the original opacity and partially transparent edge coverage; never infer transparency from brightness, color, contrast, a flat border or semantic guesses. Do not add, remove, enlarge, shrink or connect holes, cutouts or negative spaces. One continuous opaque logo forms one physical face. Its internal colors, printed symbols and border share that surface. Never separate them into mounted parts, cut channels around them or add internal rear glow. With Halo, cast light from behind the physical contour onto exposed wall only. A solid face or logo plate must stay solid in both DAY and NIGHT; no wall may become visible through any originally opaque area. Translucent light transmission is not a hole and never permits seeing the wall through an opaque source region. No-backer means no ADDITIONAL backing structure; it does not remove any opaque region already present in ARTWORK. Face disabled means no additional fabricated face, not permission to erase or hollow the source artwork. Preserve the confirmed 2D material-color regions; apply a CUSTOM color only to the named surface explicitly selected by the user, never infer a recolor or flatten other colored graphics. DAY, NIGHT and every refinement must share exactly the same projected front graphic, opaque/transparent topology, dimensions, relative layout and material-color assignments. Only the specified 3D depth, physically plausible shading and selected illumination may change; keep the confirmed front face intact. This identity lock takes priority over generic letter construction, no-backer, lighting and refinement instructions. Any altered front graphic or invented cutout is a failure, including a difference between DAY and NIGHT. Never treat a more attractive redesign as an improvement.";

const DAY_SUNLIGHT_AND_SHADOW =
  "DAY SUNLIGHT AND SHADOW: Use natural sunlight and sky fill for the sign's faces, returns and material highlights. Match the photograph's sunlight direction, color temperature and shadow softness. Cast contact and cast shadows onto the actual receiving surface according to extrusion depth, standoff distance and mounting contacts. Use soft daylight shadows without direct sun. Keep LEDs off and surroundings unchanged. Flat graphics stay flat.";

const ALL_CHECKS_PASS_RULE =
  "Return PASS if and only if all seven checks are PASS. Report confidence separately. Neither confidence nor elapsed time changes the verdict.";

const NIGHT_FACE_CHECK =
  "NIGHT retains the complete sign. Check each separately mounted element, including small text, against its selected lighting mode. Printed details share the solid face. Never require a separate glow or a wall gap for those details.";

const NIGHT_SMALL_TEXT_GATE =
  "NIGHT SMALL-TEXT RELEASE GATE: Inspect at full scene scale. Only for separately mounted letters with Halo selected, apply this check. If the large name glows but any small line remains dark print, the image is unfinished. Each detached letter needs rear light in the selected hue. Keep printed lines on solid artwork intact and coplanar. Expose the wall only where the original alpha is zero. Preserve size, spelling, spacing and placement.";

// Normalize inherited sign instructions independently of the review verdict
// policy. Standalone reviews retain their registry confidence threshold.
export function normalizeMockupArtworkPrompt(prompt: string): string {
  return prompt
    .replaceAll(
      "NIGHT SMALL-TEXT RELEASE GATE: Inspect the sign at its size in the complete CLEAN_PLATE frame. If the large name glows but any small line remains dark print, the image is unfinished: render that line as individual dimensional glyphs, each casting visible same-hue light onto the existing wall. Keep the wall visible between glyphs; never add a panel, glowing bar or dark patch. Preserve the small line's exact size, spelling, spacing and placement.",
      NIGHT_SMALL_TEXT_GATE,
    )
    .replaceAll(
      "NIGHT retains the complete sign; all selected large and small text lights as specified; an unlit tagline fails.",
      NIGHT_FACE_CHECK,
    )
    .replaceAll(
      "For Halo, the opaque face may stay unlit, but each large and small glyph must cast visible localized rear/wall light. A bright main word with an unlit tagline fails.",
      "For Halo, each separately mounted glyph, including a small tagline, must cast localized rear light onto the wall. Printed details share the solid face. Keep it opaque and unlit with light behind the physical perimeter only. Reject any wall showing through an opaque graphic.",
    )
    .replaceAll(
      "Do not accept a sharp rectangular black/dark panel, uniform dark box, flat mask or new backing surface behind the letters",
      "Preserve solid dark regions of the original artwork. Reject an additional panel, dark box, flat mask or backing surface behind the sign",
    )
    .replaceAll(
      "build the selected light effect around every visible glyph and logo part in that element",
      "apply the selected lighting to each physical face of that element",
    )
    .replaceAll(
      "Every visible glyph and logo part in ARTWORK, including all small lower text and taglines, is part of this sign and receives the selected",
      "Each physical element of ARTWORK, including all small lower text and taglines on separately mounted pieces, receives the selected",
    );
}

/** Update only known legacy rules in frozen sign prompts and review profiles. */
export function normalizeMockupAcceptancePrompt(prompt: string): string {
  return (
    normalizeMockupArtworkPrompt(prompt)
      // Signed Refine inputs can still contain the earlier per-glyph instructions.
      .replaceAll(
        "wall texture between and around every glyph at the requested scene exposure",
        "wall texture in the gaps only where ARTWORK is fully transparent at the requested scene exposure",
      )
      .replaceAll(
        "each glyph, including each small tagline character, casts",
        "each detached glyph, including each small tagline character, casts",
      )
      .replaceAll(
        "Build separate dimensional letter forms;",
        "Build separate dimensional forms only for physically separated letters or logo pieces;",
      )
      .replaceAll(
        "verdict PASS requires confidence at least 0.95 and all seven checks PASS.",
        ALL_CHECKS_PASS_RULE,
      )
      .replaceAll(
        "Overall PASS requires all seven checks to be PASS and confidence at least 0.95.",
        ALL_CHECKS_PASS_RULE,
      )
      .replaceAll(
        "If any check is FAIL or UNCERTAIN, or if you cannot finish a fully compliant image within 90 seconds, still return",
        "Aim to finish within 90 seconds. If any check is FAIL or UNCERTAIN, still return",
      )
      .replaceAll(
        "When any check is not PASS or the 90-second target is missed, use verdict REJECT or UNCERTAIN",
        "When any check is not PASS, use verdict REJECT or UNCERTAIN",
      )
  );
}

function visualReviewSelfCheck(hasReplacement: boolean): string {
  const removalCheck = hasReplacement
    ? "for each replacement preserve the existing box, retainer and hardware and change only the face, removing old hardware only on a separately requested new build"
    : "remove only the replaced target sign and old hardware";
  const sideCheck = hasReplacement
    ? "replacement faces retain the existing sides and depth unchanged. For a new build check the specified return color, depth and separation from the face"
    : "selected face and narrow physical Return have distinct colors and depth along the wall normal";
  return `MANDATORY VISUAL REVIEW GATE, inspect each selected element independently: artworkIdentity: preserve all main/small glyphs, icons, spelling, spacing and shape after wall-plane projection. frontFaceShape: the installed sign's front-face outline, corner radii, aspect ratio and confirmed size exactly match the frozen ARTWORK and locked PLACEMENT_REFERENCE; a rounded rectangle keeps its rounded corners, no edge is squared off or redrawn, no generic rectangle/cabinet/panel/backer replaces the confirmed face, and the sign is not scaled up or down — FAIL if the confirmed 2D shape or size changed. oldSignRemoved: ${removalCheck}. dayLightsOff: DAY has no new sign LED/glow. nightSignPresent: ${NIGHT_FACE_CHECK} sceneConsistency: preserve facade and wall texture; no dark rectangle or invented backer; align to an oblique wall's vanishing directions, foreshortening and contacts. returnAppearance: ${sideCheck}. Always return one full-frame edited image at CLEAN_PLATE aspect ratio, even when review finds failures or the 90-second target is missed; the image must never be withheld. Try to correct visible failures before emitting the image. In a separate text part return compact JSON {"verdict":"PASS"|"REJECT"|"UNCERTAIN","confidence":0..1,"checks":{artworkIdentity,frontFaceShape,oldSignRemoved,dayLightsOff,nightSignPresent,sceneConsistency,returnAppearance},"failedChecks":[...],"failures":[{"check":"...","reason":"...","fix":"..."}],"optimizationNotes":"..."}; each check must be PASS, FAIL or UNCERTAIN, failedChecks must list every non-PASS check, and failures must contain exactly one entry for every non-PASS check. Each failure.reason must name the observed violation of that acceptance rule, and each failure.fix must be a concrete image-editing instruction that corrects it while preserving every already-passing rule. optimizationNotes must summarize the same fixes. ${ALL_CHECKS_PASS_RULE} Aim to finish within 90 seconds. If any check is FAIL or UNCERTAIN, still return the best full-frame image you can produce together with that JSON using verdict REJECT or UNCERTAIN, every failedChecks entry and usable optimizationNotes. Never omit the image because review failed. This mandatory self-review does not waive deterministic QA or independent visual review. On verdict PASS, failedChecks, failures and optimizationNotes must all be empty; no refinement notes are carried forward. The JSON must never appear inside the image.`;
}

function oneLine(value: string, field: string, maxLength = 240): string {
  const normalized = value.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
  if (!normalized || normalized.length > maxLength)
    throw new Error(`INVALID_${field}`);
  return normalized;
}

function colorDescription(color: MockupColor): string {
  if (color.source === "ARTWORK")
    return "match the exact corresponding ARTWORK color";
  if (color.source !== "CUSTOM" || typeof color.srgb !== "string") {
    throw new Error("INVALID_MOCKUP_COLOR");
  }
  const srgb = color.srgb.toUpperCase();
  if (!/^#[0-9A-F]{6}$/.test(srgb)) throw new Error("INVALID_MOCKUP_COLOR");
  return `${srgb} sRGB`;
}

function validatePlacement(placement: MockupPromptPlacement): void {
  if (
    !Number.isFinite(placement.centerX) ||
    placement.centerX < 0 ||
    placement.centerX > 1 ||
    !Number.isFinite(placement.centerY) ||
    placement.centerY < 0 ||
    placement.centerY > 1 ||
    !Number.isFinite(placement.widthRatio) ||
    placement.widthRatio <= 0 ||
    placement.widthRatio > 1 ||
    (placement.heightRatio !== undefined &&
      (!Number.isFinite(placement.heightRatio) ||
        placement.heightRatio <= 0 ||
        placement.heightRatio > 1)) ||
    !Number.isFinite(placement.rotationDegrees) ||
    placement.rotationDegrees < -180 ||
    placement.rotationDegrees > 180
  ) {
    throw new Error("INVALID_MOCKUP_PLACEMENT");
  }
}

/** ARTWORK already includes the printed design, diffuser and front retainer.
 * Extrusion and the selected support are the only geometry to add. */
function supportConstruction(support: MockupSupport) {
  const name =
    support.mount === "Raceway Mount"
      ? "horizontal wiring raceway"
      : "rectangular backer";
  return `Place one ${name} in ${support.color} sRGB directly behind the artwork, centered, ${support.width}% × ${support.height}% of the artwork width and height respectively. Preserve artwork size. The support is separate, opaque, unlit and attached to the wall.`;
}

function filmConstruction(film: MockupFilm) {
  return `Apply ${film.material === "opaque" ? "opaque vinyl" : film.material} film ${film.color} behind this graphic, centered at ${film.width}% × ${film.height}% of its width and height. Keep the foreground unchanged. Clip film to the glass, preserve mullions, handles and reflections. No rigid substrate, cabinet, extrusion or illumination. The film is independent of the artwork alpha.`;
}

function cabinetLighting(
  cabinet: CabinetDraft,
  renderMode: MockupRenderMode,
  id: string,
): string {
  if (renderMode === "DAY" || cabinet.light === "off")
    return "White internal LEDs OFF. Show only reflected scene light on the face. No emission, glow or spill.";
  const edge =
    cabinet.mode === "face-replacement"
      ? "Transmitted light reaches the inside lip of the existing retainer. Keep the original metal opaque."
      : cabinet.trim > 0
        ? "Transmitted light reaches the inside lip of the opaque retainer. Preserve its exact width and finish."
        : "Carry the diffuse light all the way to the open edges without adding a rim.";
  return [
    "White internal LEDs ON. Make the entire diffuser read as one broad luminous surface at full scene scale. Light travels from inside the box through the panel from center to edges. Keep the exposed substrate much brighter than the adjacent unlit wall across the left, center and right, with a bright even core and soft falloff just inside the opening.",
    "Expose white material near luminous white with visible surface detail. For colored material keep the selected tint and raise transmitted brightness well above ambient. Preserve dark opaque ink, print contrast and sharp glyphs.",
    edge,
    "Add subtle diffuse reflections only on nearby surfaces facing the panel. Follow their texture, color and occlusion, fading with distance. Keep the brightest light inside the diffuser, with no neon outline, rear halo or glowing metal.",
    `FAIL nightSignPresent for ${id} if the center looks passive, the panel is dim at scene scale or only the letters or edges glow. Correct the internal emission without enlarging the face or darkening the scene to fake contrast.`,
  ].join(" ");
}

function cabinetConstruction(
  cabinet: CabinetDraft,
  renderMode: MockupRenderMode,
  id: string,
): string {
  const { openingWidth, openingHeight, projection } =
    cabinetQuantities(cabinet);
  const graphic = `The ${cabinet.faceColor ? `${cabinet.faceColor} sRGB` : "white"} ${cabinet.material} diffuser has a clear opening of ${openingWidth} x ${openingHeight} in. The graphic is already fitted at ${cabinet.artScale}% with center offsets (${cabinet.artX}%, ${cabinet.artY}%) of the opening in ARTWORK. Preserve that exact fit and clipping. Never apply these transforms twice. Every glyph and logo is flat print on the same continuous face. Never extrude ink contours, cut holes through the diffuser or expose the wall inside the cabinet.`;
  const lighting = cabinetLighting(cabinet, renderMode, id);
  if (cabinet.mode === "face-replacement") {
    return [
      `FACE REPLACEMENT ${id}. Replace only the printed front panel in the existing visible opening. Keep the existing cabinet, original retainer, body, depth, finish, supports and mounting hardware exactly as photographed. Never construct a new box, add a frame, cover the retainer or add hardware. Match the opening's perspective in CLEAN_PLATE. The placement identifies the final projected bounds of this opening. Match the exact width, height and center in both views. If the cabinet is absent, leave the site unchanged and report the missing cabinet during review.`,
      graphic,
      lighting,
      "Only the diffuser can transmit light. Keep the trim, sides and support passive with no rear halo or edge glow.",
    ].join(" ");
  }
  const support =
    cabinet.mount === "raceway"
      ? `one raceway ${cabinet.railWidth} x ${cabinet.railHeight} x ${cabinet.railDepth} in`
      : cabinet.mount === "backer"
        ? `one rectangular aluminum backer ${cabinet.boardWidth} x ${cabinet.boardHeight} x ${cabinet.boardDepth} in`
        : null;
  return [
    `CABINET ${id} is a single rectangular Cabinet/Lightbox Sign, ${cabinet.width} x ${cabinet.height} x ${cabinet.depth} in (width x height x depth). Use these design dimensions for proportions only. PLACEMENT_REFERENCE fixes the front face's final projected bounds on the photograph. Keep the same width, height, center and four edge limits including the retainer. Trace the local wall seams, door headers and roofline in CLEAN_PLATE. Align the rear perimeter with the wall vanishing directions, then align the intact face to that wall within its locked image bounds and build opaque ${cabinet.bodyColor} sRGB returns behind its outer perimeter only.`,
    graphic,
    cabinet.trim > 0
      ? `Keep the existing ${cabinet.trim} in opaque ${cabinet.trimColor} sRGB retainer inside the four outer edges. Never add a second border.`
      : "The face is edge to edge. Keep it free of trim.",
    support
      ? `Attach the body to ${support} in ${cabinet.mountColor} sRGB seated on the wall, center offset (${cabinet.mountX}, ${cabinet.mountY}) in from the body center (+X right, +Y down). Show connected box-to-support and ${cabinet.mount === "raceway" ? "raceway-to-wall" : "backer-to-wall"} contact where visible. Preserve occlusion behind the box.`
      : "Flush Mount seats the box directly against the wall without standoffs, raceway or backer. No visible strip of wall or air between the rear edge and the wall.",
    `Wall to face projection is ${projection} in. The narrow contact shadow starts exactly at the wall attachment and softens away along the photographed light direction. Match local exposure, grain and sharpness. No detached shadow, screen-parallel bevel, uniform outline or generic drop shadow. Body, retainer and support remain non-emissive with no rear halo or luminous outline.`,
    lighting,
  ].join(" ");
}

function buildCompositionPrompt(
  composition: MockupTextComposition,
  renderMode: MockupRenderMode,
  refinement?: string,
): BuiltMockupPrompt {
  const hasCabinet =
    composition.textLines.some((line) => line.cabinet) ||
    composition.artworkElements.some((element) => element.spec.cabinet);
  const lines = [
    "TASK: Create one photorealistic full-frame installed-sign composition from the supplied immutable images.",
    "INPUTS: CLEAN_PLATE is the sole environment base (saved Cleanup result or original selected photo). ARTWORK is the frozen compound image containing exact glyph paths and uploaded artwork. PLACEMENT_REFERENCE fixes the compound footprint and each element's position. CURRENT_RENDER, when supplied, is only the paired DAY geometry reference or refinement candidate. SOURCE_SCENE_LABEL, when supplied, is the saved classification of the original photo; otherwise classify CLEAN_PLATE visually.",
    `FROZEN COMPOSITION: version=1; artworkHash=${composition.artworkHash}; compoundPixels=${composition.widthPixels}x${composition.heightPixels}. Bounds below are normalized (x,y,width,height) within ARTWORK, not a new photo placement. Each photo placement is normalized to CLEAN_PLATE.`,
    "ELEMENT AUTHORITY: Each element's own specification takes priority over the top-level summary. Never apply the Primary element's construction, colors or lighting to other elements. Safe IDs below are generated array indexes, never printed labels. Separate each element by its compound bounds and preserve its exact frozen glyph contours, spelling, proportions, kerning, spacing, baseline, negative spaces and icon contours from ARTWORK. Do not regenerate typography from a font name, infer missing text, merge elements, add labels or substitute glyphs.",
    hasCabinet
      ? "Match each named sRGB material to its specified surface under local lighting. Return color follows physical sidewalls only. Preserve the printed colors on each cabinet and use trim color only on the front retainer. Never display COMPONENT_COLOR_REFERENCE chips or labels."
      : "SURFACE COLOR AUTHORITY: Each CUSTOM sRGB value overrides the corresponding ARTWORK color on that named surface, in both DAY and NIGHT. Only ARTWORK-source components inherit their corresponding source color. The face color belongs only to the face; return color only to the narrow extruded sidewall, including inner counters; trim and backer colors only to those selected surfaces. Never transfer, mix, blend or interpolate colors across these component boundaries, even on oblique views. Material colors describe reflectance and hue, not fixed pixel brightness: preserve hue while matching local exposure, texture, reflections, white balance and shading. COMPONENT_COLOR_REFERENCE chips, when supplied, confirm named CUSTOM colors; never reproduce chips or labels in the result.",
  ];
  const elements = [
    ...composition.textLines.map((line, index) => ({
      kind: "TEXT",
      id: `text-${index + 1}`,
      index: index + 1,
      bounds: line.bounds,
      placement: line.placement,
      spec: mockupTextLineSpec(line),
    })),
    ...composition.artworkElements.map((artwork, index) => ({
      kind: "ARTWORK",
      id: `artwork-${index + 1}`,
      index: index + 1,
      bounds: artwork.bounds,
      placement: artwork.placement,
      spec: artwork.spec,
    })),
  ];
  const nightModes = new Set<MockupPromptSpec["lighting"]>();
  const illuminatedElementIds: string[] = [];
  const noBackerElementIds: string[] = [];
  for (const element of elements) {
    const { spec, bounds, placement } = element;
    const enabledLight =
      spec.led.enabled && spec.lighting !== "Non-illuminated";
    const illumination = spec.cabinet
      ? renderMode === "NIGHT" && spec.cabinet.light === "internal"
        ? "internal LED transmission through the full diffuser"
        : "internal LEDs OFF"
      : !enabledLight
        ? "Non-illuminated; no LED glow, halo or spill"
        : renderMode === "DAY"
          ? `${spec.lighting}; LED OFF in DAY; no emission, halo or spill; NIGHT LED=${colorDescription(spec.led.color)}`
          : `${spec.lighting}; LED=${colorDescription(spec.led.color)}; local emission strongest at source, fading continuously through near/middle/far wall zones`;
    if (renderMode === "NIGHT" && !spec.cabinet) {
      if (enabledLight) {
        nightModes.add(spec.lighting);
        illuminatedElementIds.push(element.id);
      }
    }
    if (
      !spec.backer.enabled &&
      !spec.support &&
      [
        "Channel Letters",
        "Channel Shape (Beta)",
        "Dimensional Letters",
      ].includes(spec.signType)
    )
      noBackerElementIds.push(element.id);
    lines.push(
      `ELEMENT kind=${element.kind} id=${element.id} index=${element.index}; bounds=(${bounds.x},${bounds.y},${bounds.width},${bounds.height}); photoPlacement=(${placement.centerX},${placement.centerY},${placement.widthRatio},${placement.heightRatio ?? (spec.cabinet ? "use-cabinet-aspect-ratio" : "derive-from-frozen-contours")},${placement.rotationDegrees}deg).`,
      ...(isFlatSign(spec.signType) && placement.heightRatio !== undefined ? [FLAT_SIZE_RULE] : []),
      `SPEC ${element.id}: ${spec.signType}; material=${spec.material}; mounting=${spec.cabinet?.mode === "face-replacement" ? "preserve existing hardware" : spec.mounting}; face=${spec.face.enabled ? colorDescription(spec.face.color) : "disabled"}; return=${spec.return.enabled ? colorDescription(spec.return.color) : "disabled"}; trim=${spec.trim?.enabled ? colorDescription(spec.trim.color) : "disabled"}; backer=${spec.backer.enabled ? `enabled, color=${colorDescription(spec.backer.color)}` : "disabled"}; lighting=${illumination}.`,
      ...(spec.support ? [supportConstruction(spec.support)] : []),
      spec.film
        ? filmConstruction(spec.film)
        : spec.cabinet
          ? cabinetConstruction(spec.cabinet, renderMode, element.id)
          : `CONSTRUCTION ${element.id}: ${SIGN_TYPE_RULES[spec.signType]} ${MATERIAL_RULES[spec.material]} ${MOUNTING_RULES[spec.mounting]}`,
    );
  }
  for (const mode of nightModes) {
    // Shared construction language applies only to elements explicitly selecting this mode.
    lines.push(
      `LIGHTING CONSTRUCTION ${mode}: ${LIGHTING_RULES[mode as keyof typeof LIGHTING_RULES]}`,
    );
  }
  if (renderMode === "NIGHT") {
    if (illuminatedElementIds.length) {
      lines.push(
        `COMPLETE ARTWORK LIGHTING: For illuminated elements ${illuminatedElementIds.join(", ")}, apply the selected lighting to each physical face of that element, including all small lower text and taglines; do not light only the large headline. Use that element's own SPEC lighting mode and LED color for every glyph: Halo keeps front faces opaque and unlit while each detached glyph, including each small tagline character, casts its own soft rear glow onto the wall; Front-lit lights each face; Combination does both. Never replace a row of small characters with one glowing bar or shared backer. Other elements keep their own selected lighting, including OFF. Preserve every glyph's original size and position.`,
      );
    }
  }
  if (noBackerElementIds.length) {
    lines.push(
      `NO-BACKER WALL — DAY AND NIGHT: Elements ${noBackerElementIds.join(", ")} have no backer. Construct only their individual letters or logo shapes and selected mounting hardware directly on the existing wall. The transparent ARTWORK pixels are empty space, never black material; white ARTWORK pixels are opaque white sign shapes. Show the CLEAN_PLATE wall texture in the gaps only where ARTWORK is fully transparent at the requested scene exposure. Do not invent a rectangular dark patch, black box, backer panel, uniform shadow, hard-edged mask or vignette behind the sign in either view. Only the physical glyphs, narrow contact shadows and selected local NIGHT lighting may cover the wall.`,
    );
  }
  return finishCompositionPrompt(
    lines,
    renderMode,
    elements.map(({ spec }) => spec),
    refinement,
  );
}

function finishCompositionPrompt(
  lines: string[],
  renderMode: MockupRenderMode,
  specs: readonly MockupPromptSpec[],
  refinement?: string,
): BuiltMockupPrompt {
  const cabinetsOnly = specs.every(({ cabinet }) => cabinet !== undefined);
  const hasReplacement = specs.some(
    ({ cabinet }) => cabinet?.mode === "face-replacement",
  );
  const replacementsOnly = specs.every(
    ({ cabinet }) => cabinet?.mode === "face-replacement",
  );
  if (hasReplacement)
    lines.push(
      "Apply all construction, removal and installation rules exclusively to elements that request new signs. Every FACE REPLACEMENT keeps its original enclosure intact. This protection takes priority over all generic sign rules and refinement requests.",
    );
  lines.push(
    replacementsOnly
      ? "Match the existing opening and all four inside edges of the retainer. Preserve the original cabinet contours and projection in both views."
      : cabinetsOnly
        ? "Read facade lines and openings in CLEAN_PLATE to determine wall perspective. Keep body depth perpendicular to that plane, supports attached to the wall, and contact shadows consistent with the photographed light."
        : "PERSPECTIVE AND INSTALLATION: Read CLEAN_PLATE facade lines, joints and opening edges for the local wall plane, outward normal, camera perspective and vanishing directions. Photo placement fixes position, scale and in-plane roll; do not treat 2D rotation as wall perspective or invent measured dimensions. Project each intact element onto its receiving surface with the correct foreshortening and converging baselines. For near-frontal walls keep subtle depth without inventing a dramatic angle. Dimensional faces project forward along the wall normal; their returns connect to the mounted rear, with plausible extrusion depth, directional contact shadows and real mounting contacts. Flush Mount uses direct contact or only minimal physically necessary halo standoffs; Raceway Mount seats its raceway on the wall; Backer Mount seats its selected panel on the wall. No floating gap, shifted face duplicate, screen-space return outline, unselected support or flat decal substitute for dimensional construction. Flat types stay flat. Freestanding and vehicle/window elements follow their actual receiving surface.",
    specs.some(({ cabinet }) => cabinet)
      ? "2D/DAY/NIGHT REGISTRATION: For each cabinet, PLACEMENT_REFERENCE shows the full-color cabinet face at its final projected size and position. Keep it in place, including its print and any specified trim. For a replacement this covers only the existing opening. Never shrink the panel or move its four edges. Do not stretch, crop, refit or reproject it for perspective, depth, shadows or illumination. This cabinet rule takes priority over general perspective instructions. Use paired DAY geometry when supplied. Preserve all element placements, material assignments and glyph coordinates. Remove only guide contours on other signs."
      : "2D/DAY/NIGHT REGISTRATION: PLACEMENT_REFERENCE fixes each element's confirmed position, front-face width and height, and in-plane roll. Keep every element's identity, inventory, spacing and ARTWORK topology. Project each intact element onto its receiving wall plane with the correct vanishing directions; preserve confirmed dimensions rather than rescaling to fit. DAY and NIGHT sign faces must match each other at the same projected silhouette and per-glyph coordinates, including baseline, foreshortening, depth and mounting contacts. Paired DAY CURRENT_RENDER locks this geometry for NIGHT. Keep all material assignments and colors; remove every placement guide mark.",
    renderMode === "DAY"
      ? "DAY VIEW: If CLEAN_PLATE is nighttime, convert the entire scene to natural sunlit daytime: replace night sky/exposure, lift dark ambient regions, and switch off every existing electric light, lit-window emission and glow while preserving physical fixtures and objects. If already daytime, preserve its daylight exposure and colors. All new element LEDs are OFF: no emission, halo or light spill, regardless of selected NIGHT lighting. Render selected material colors, fabricated depth and contact shadows in coherent daylight."
      : cabinetsOnly
        ? "NIGHT VIEW. Match the paired DAY sign and relight the scene. Preserve existing night exposure, practical lights and reflections on a night source. For a daylight source, create coherent post-sunset exposure across sky, building and ground. Keep facade details legible. Apply only the specified internal lighting for each box."
        : "NIGHT VIEW: If CLEAN_PLATE is already night, preserve its ambient scene, practical lights and reflections. If daytime, create coherent post-sunset sky, wall, glass, ground and vegetation exposure with legible facade detail. Keep all physical fixtures and objects. Relight the same installed DAY geometry. Activate only the elements selecting illumination, each in its own mode and LED color; do not illuminate Non-illuminated elements. Emission must be strongest at its own source and fade naturally with distance, occlusion and wall texture, balanced against existing practical lights. Do not substitute uniform wall brightening, a luminous contour ribbon or unrelated lights for physical emission. A Halo face is opaque, passive and scene-shaded, including white faces; the brightest light is behind it on the receiving wall. Colored returns are physical sidewalls, never emissive outlines. Do not copy daylight face luminance into NIGHT or crush the scene to featureless black.",
  );
  if (refinement?.trim()) {
    lines.push(
      `ADDITIONAL USER ADJUSTMENT (lower priority than every element specification and preservation rule): ${oneLine(refinement, "REFINEMENT", 4000)}`,
    );
  }
  lines.push(
    hasReplacement
      ? "Preserve the complete CLEAN_PLATE scene and camera, including the building outline, windows, doors, facade seams, fixtures, vehicles and neighboring signs. Keep every object in place with its original shape, size, perspective and occlusion. Allow only the requested day or night conversion, selected sign lighting and explicitly authorized edits. For each replacement, exchange the old printed panel only. Preserve the frame and every other part. A separately selected new sign may replace its own target and hardware only."
      : "ENVIRONMENT IDENTITY AND PRESERVATION: Keep the same camera, framing, building outline, roofline, windows, doors, facade seams, lamps, vehicles, pavement, furniture, trees, neighboring signs and other protected objects as CLEAN_PLATE: identical counts, silhouettes, coordinates, scale, geometry, material boundaries and occlusion order. Inspect the selected target footprint: replace the existing target sign and its directly caused old hardware/light/shadow when present, or add the composition when absent. Preserve unrelated signs and objects. Outside the requested full-scene DAY/NIGHT lighting conversion and the new signs' physical light/shadow, alter only the selected target sign. User adjustments cannot override geometry, selected colors, element specifications or these preservation rules.",
    replacementsOnly
      ? "ORIGINAL 2D FRONT-FACE SHAPE LOCK — Fit the frozen graphic to the existing clear opening. Keep the exact graphic shapes, spacing, clipping and size inside the original retainer."
      : cabinetsOnly
        ? "ORIGINAL 2D FRONT-FACE SHAPE LOCK — Keep the confirmed outer rectangle, retainer width, opening and printed graphic exactly as frozen in ARTWORK. Place depth and supports behind it. Never resize the face to fit the supports or the sign area."
        : ORIGINAL_FRONT_FACE_SHAPE,
    MOCKUP_ARTWORK_IDENTITY_LOCK,
    ...(renderMode === "DAY" ? [DAY_SUNLIGHT_AND_SHADOW] : []),
    visualReviewSelfCheck(hasReplacement),
    "OUTPUT: Always return one full-frame edited image at CLEAN_PLATE aspect ratio with no labels, text annotations, measurements, UI handles, masks, colored boxes, comparison dividers, captions or watermark. In a separate text part always return the required review JSON. When all seven MANDATORY VISUAL REVIEW GATE checks are PASS, use verdict PASS and leave failedChecks, failures and optimizationNotes empty. When any check is not PASS, use verdict REJECT or UNCERTAIN and include failedChecks, failures with one reason and concrete fix per failed rule, and optimizationNotes; still return the image.",
  );
  // No character cap: multi-sign compositions legitimately exceed a fixed
  // limit, and the bounded input contracts (<=20 rows, <=200 chars/row,
  // <=20 artwork elements, <=4000 refinement chars) already cap total size.
  return { text: lines.join("\n") };
}

export function buildMockupPrompt(
  spec: MockupPromptSpec,
  placement: MockupPromptPlacement,
  renderMode: MockupRenderMode,
  refinement?: string,
): BuiltMockupPrompt {
  validatePlacement(placement);
  if (renderMode !== "DAY" && renderMode !== "NIGHT") {
    throw new Error("UNSUPPORTED_MOCKUP_RENDER_MODE");
  }
  if (
    spec.cabinet !== undefined ||
    spec.film !== undefined ||
    spec.support !== undefined
  ) {
    const { composition: _composition, ...standalone } = spec;
    validateArtworkSpec(standalone);
  }
  if (spec.composition !== undefined) {
    if (placement.rotationDegrees !== 0)
      throw new Error("MOCKUP_TEXT_COMPOSITION_ROTATION_UNSUPPORTED");
    if (
      placement.heightRatio === undefined ||
      placement.centerX - placement.widthRatio / 2 < 0 ||
      placement.centerX + placement.widthRatio / 2 > 1 ||
      placement.centerY - placement.heightRatio / 2 < 0 ||
      placement.centerY + placement.heightRatio / 2 > 1
    )
      throw new Error("INVALID_MOCKUP_PLACEMENT");
    const composition = validateMockupTextComposition(spec.composition);
    // The top-level selection mirrors the first frozen line or, if this is
    // artwork-only, the first uploaded element. Other items are independent.
    const support = composition.textLines.length
      ? composition.textLines[0]?.support
      : composition.artworkElements[0]?.spec.support;
    if (
      support?.mount !== spec.support?.mount ||
      support?.color !== spec.support?.color ||
      support?.width !== spec.support?.width ||
      support?.height !== spec.support?.height
    )
      throw new Error("MOCKUP_TEXT_COMPOSITION_INVALID");
    const film = composition.textLines.length
      ? composition.textLines[0]?.film
      : composition.artworkElements[0]?.spec.film;
    if (
      film?.material !== spec.film?.material ||
      film?.color !== spec.film?.color ||
      film?.width !== spec.film?.width ||
      film?.height !== spec.film?.height
    )
      throw new Error("MOCKUP_TEXT_COMPOSITION_INVALID");
    const primary = composition.textLines.length
      ? composition.textLines[0]?.cabinet
      : composition.artworkElements[0]?.spec.cabinet;
    if (primary || spec.cabinet) {
      if (
        !primary ||
        !spec.cabinet ||
        Object.keys(primary).length !== Object.keys(spec.cabinet).length ||
        (Object.keys(primary) as (keyof CabinetDraft)[]).some(
          (key) => primary[key] !== spec.cabinet?.[key],
        )
      )
        throw new Error("MOCKUP_TEXT_COMPOSITION_INVALID");
    }
    return buildCompositionPrompt(composition, renderMode, refinement);
  }
  if (spec.cabinet) {
    return finishCompositionPrompt(
      [
        spec.cabinet.mode === "face-replacement"
          ? "Create one photorealistic full-frame face replacement. CLEAN_PLATE is the authority for the existing enclosure and entire site. ARTWORK contains the fitted replacement panel. CURRENT_RENDER, when supplied, locks the paired DAY geometry or identifies the image to refine. Use SOURCE_SCENE_LABEL when supplied."
          : "Create one photorealistic full-frame installed sign. CLEAN_PLATE is the sole environment base. Use SOURCE_SCENE_LABEL for the original photo when supplied, otherwise classify it visually. ARTWORK contains the complete confirmed cabinet face. CURRENT_RENDER, when supplied, is the paired DAY geometry reference for NIGHT or the image to refine.",
        `Placement center (${placement.centerX}, ${placement.centerY}) normalized. Width ${placement.widthRatio} of image width. ${placement.heightRatio === undefined ? "Preserve the cabinet's width to height ratio." : `Height ${placement.heightRatio} of image height.`} Rotation ${placement.rotationDegrees} degrees.${spec.cabinet.mode === "face-replacement" ? "" : ` Mounting ${spec.mounting}.`}`,
        cabinetConstruction(spec.cabinet, renderMode, "artwork-1"),
      ],
      renderMode,
      [spec],
      refinement,
    );
  }
  const signRule = SIGN_TYPE_RULES[spec.signType];
  if (!signRule) throw new Error("UNSUPPORTED_MOCKUP_SIGN_TYPE");
  if (!MATERIALS.has(spec.material)) {
    throw new Error("UNSUPPORTED_MOCKUP_MATERIAL");
  }
  if (!MOUNTINGS.has(spec.mounting)) {
    throw new Error("UNSUPPORTED_MOCKUP_MOUNTING");
  }
  if (!LIGHTING_MODES.has(spec.lighting)) {
    throw new Error("UNSUPPORTED_MOCKUP_LIGHTING");
  }
  const isFlat = isFlatSign(spec.signType);
  if (isFlat && spec.return.enabled) {
    throw new Error("UNSUPPORTED_FLAT_SIGN_RETURN");
  }
  if (isFlat && spec.trim?.enabled) {
    throw new Error("UNSUPPORTED_FLAT_SIGN_TRIM");
  }
  if (isFlat && spec.led.enabled)
    throw new Error("UNSUPPORTED_FLAT_SIGN_LIGHTING");
  if (spec.mounting === "Backer Mount" && !spec.backer.enabled) {
    throw new Error("BACKER_MOUNT_REQUIRES_BACKER");
  }

  const lines = [
    "TASK: Create one photorealistic full-frame sign mockup from the supplied images.",
    renderMode === "DAY"
      ? "DAY OUTPUT PRIORITY: If the original photograph is NIGHT, first make the entire scene look naturally sunlit: lift dark ambient areas, replace night sky/exposure, and switch off every existing electric light and its glow. Preserve the physical lamps, windows, building and objects. Scene-wide lighting conversion is required; geometry preservation does not mean preserving night exposure or lit windows. Then integrate the selected unlit 3D sign with the chosen material colors."
      : "NIGHT OUTPUT PRIORITY: Preserve an original NIGHT photograph's ambient scene and practical lights. Add the selected 3D sign and its locally fading illumination without changing unrelated physical objects.",
    "INPUTS: CLEAN_PLATE is the selected site photograph and sole environment base: use the saved Cleanup result when available, or the original selected photo. ARTWORK is the exact logo and lettering reference. PLACEMENT_REFERENCE fixes the intended location and confirmed scale, orientation and footprint before wall-plane projection. Inspect that target area: replace the existing target sign when one is present; add the selected sign when no target sign is present. Preserve all unrelated signs and objects. If CURRENT_RENDER is supplied for refinement, edit it while consulting CLEAN_PLATE and ARTWORK as immutable references. If CURRENT_RENDER is the paired DAY render for a NIGHT render, use it only to lock the new sign's geometry, position, size, perspective, construction, material assignments and selected colors; use CLEAN_PLATE as the authority for the source environment.",
    "SOURCE SCENE — AUTO: Use SOURCE_SCENE_LABEL when supplied; it is the image model's saved DAY or NIGHT classification of the original uploaded photograph. Do not reclassify the cleaned plate; do not ask the user to choose a source mode. If no saved label is supplied, classify CLEAN_PLATE visually from the photographed sky, ambient exposure and existing practical lights. Keep every building, fixture, window, vehicle, tree and other non-target object in place. A sign already in the selected placement is the replacement target, not an unrelated object.",
    "SPECIFICATION:",
    `- Sign type: ${spec.signType}. ${signRule}`,
    `- Fabrication: ${oneLine(spec.fabrication, "FABRICATION")}. Material: ${spec.material}. Mounting: ${spec.mounting}.`,
    spec.film
      ? filmConstruction(spec.film)
      : `- Material behavior: ${MATERIAL_RULES[spec.material]}`,
    `- Installation: ${MOUNTING_RULES[spec.mounting]}`,
    ...(spec.support ? [supportConstruction(spec.support)] : []),
    ...(isFlat && placement.heightRatio !== undefined ? [FLAT_SIZE_RULE] : []),
    `- Placement center: (${placement.centerX}, ${placement.centerY}) normalized. Width: ${placement.widthRatio} of image width.${placement.heightRatio === undefined ? " Preserve the exact uploaded artwork proportions before wall projection; derive height from ARTWORK." : ` Height: ${placement.heightRatio} of image height.`} Rotation: ${placement.rotationDegrees} degrees. Follow PLACEMENT_REFERENCE for location and confirmed footprint; derive wall perspective from CLEAN_PLATE and do not guess physical dimensions.`,
    `- Face: ${spec.face.enabled ? colorDescription(spec.face.color) : "disabled; do not add a separately fabricated face"}.`,
  ];

  if (!isFlat) {
    lines.push(
      `- Return/side: ${spec.return.enabled ? colorDescription(spec.return.color) : "disabled; do not add a separately colored return"}.`,
    );
    if (spec.trim) {
      lines.push(
        `- Trim/edge: ${spec.trim.enabled ? colorDescription(spec.trim.color) : "disabled; do not add a separately colored trim"}.`,
      );
    }
  }

  lines.push(
    `- Backer/background panel: ${spec.backer.enabled ? `${oneLine(spec.backer.material, "BACKER_MATERIAL")} in ${colorDescription(spec.backer.color)}` : "none; do not add any panel"}.`,
    "COLOR AUTHORITY: Every CUSTOM sRGB value is an explicit override of the corresponding color in ARTWORK. Match that exact selected hue on its named fabricated component; do not sample, preserve or blend back to ARTWORK's original color. Only a component set to ARTWORK may inherit that component's exact artwork color. If COMPONENT_COLOR_REFERENCE is supplied, its labeled color chips are the visual authority for CUSTOM components; never reproduce its labels or swatches in the site image.",
  );

  if (WALL_MOUNTED_DIMENSIONAL_TYPES.has(spec.signType)) {
    lines.push(
      "PLACEMENT GUIDE: The neutral contour in PLACEMENT_REFERENCE is only a coordinate guide for the confirmed footprint, not an installed sign, perspective-correct face, emitting edge, decal or material sample. Reconstruct a physically mounted dimensional object in the same intended wall region from ARTWORK and SPECIFICATION, allowing the local wall perspective to foreshorten its projected face; remove every guide mark from the final photograph. Do not copy a flat, uniformly filled face from any reference image. Preserve the rear wall contact, visible return and natural surface shading.",
    );
  }
  lines.push(
    "MATERIAL EXPOSURE: CUSTOM sRGB values define the selected material hue and reflectance, not a fixed pixel brightness independent of the scene. Match local exposure, light direction, white balance, surface texture and photographic sharpness. In Halo mode the front face receives only existing ambient and fixture light; it must not look self-lit or retain daylight brightness in the night scene. Keep the selected Face and Return hues distinct under that shading.",
  );

  const faceColorRule = !spec.face.enabled
    ? "Face is disabled; do not invent a fabricated face."
    : spec.face.color.source === "CUSTOM"
      ? `CUSTOM face color ${colorDescription(spec.face.color)} replaces every original ARTWORK color across all front-facing letters, symbols and logo segments.`
      : "Face source is ARTWORK; preserve each exact artwork color on its corresponding front-facing component.";
  const returnColorRule = isFlat
    ? "No dimensional return applies."
    : !spec.return.enabled
      ? "Return is disabled; do not add or color a return."
      : spec.return.color.source === "CUSTOM"
        ? `CUSTOM return color ${colorDescription(spec.return.color)} applies only to the narrow extruded sidewalls.`
        : "Return source is ARTWORK; preserve its corresponding artwork color only on the narrow extruded sidewalls.";
  const trimColorRule = !spec.trim
    ? "No separate trim color is specified."
    : !spec.trim.enabled
      ? "Trim is disabled; do not add or color trim."
      : spec.trim.color.source === "CUSTOM"
        ? `CUSTOM trim color ${colorDescription(spec.trim.color)} applies only to the selected trim surface.`
        : "Trim source is ARTWORK; preserve its corresponding artwork color only on the selected trim surface.";
  const backerColorRule = !spec.backer.enabled
    ? "Backer is disabled; do not add or color a backer."
    : spec.backer.color.source === "CUSTOM"
      ? `CUSTOM backer color ${colorDescription(spec.backer.color)} applies only to the selected backer surface.`
      : "Backer source is ARTWORK; preserve its corresponding artwork color only on the backer surface.";
  lines.push(
    `DAY/NIGHT COMPONENT COLORS — HARD REQUIREMENT: ${faceColorRule} ${returnColorRule} ${trimColorRule} ${backerColorRule} Use identical face, return, trim and backer material-color assignments in DAY and NIGHT; never restore an original artwork color on a CUSTOM component in either view. Treat each selected component color as an independent assignment: face color belongs only to the face, return color only to the return, trim color only to trim and backer color only to the backer. Never transfer, mix, blend or interpolate a selected color across component boundaries. Lighting may change apparent brightness, but must not change material hue or component color assignment.`,
  );

  const illuminated = spec.led.enabled && spec.lighting !== "Non-illuminated";
  const illuminationDescription = !illuminated
    ? "none; do not add LED glow, halo or light spill"
    : renderMode === "DAY"
      ? `${spec.lighting} selected for NIGHT only; LED system OFF in DAY with no emission, halo or light spill; LED color ${colorDescription(spec.led.color)} is reserved for NIGHT`
      : `${spec.lighting}, active only in NIGHT; LED/light color ${colorDescription(spec.led.color)}`;
  lines.push(
    `- Illumination: ${illuminationDescription}.`,
    `- Output view: ${renderMode}.`,
    "RECONSTRUCTION: Integrate the selected sign type, materials, mounting, face and optional side/trim/backer into CLEAN_PLATE according to the existing camera perspective. Preserve the local wall or scene texture and calibrate exposure, white balance, contrast, reflections and shadows for the requested DAY or NIGHT view. Preserve the site's geometry, framing and recognizable details in both views.",
    "PERSPECTIVE AND INSTALLATION: Read the CLEAN_PLATE facade lines, surface joints, cornices and opening edges near the intended location to infer the camera view, vanishing directions, local wall plane and outward normal visually; do not invent measured dimensions. PLACEMENT_REFERENCE fixes the intended position, confirmed front-face image footprint and in-plane artwork roll; do not treat the 2D rotation as a substitute for wall perspective. On an oblique wall, project the intact artwork onto the same wall plane with the correct foreshortening and converging baselines; align every letter, cabinet, backer, raceway and mounting contact points to that plane. Image-horizontal is not wall-horizontal: follow the visible facade vanishing direction even when the sign baseline is diagonal in the image. Keep wall-mounted sign geometry coplanar with its receiving wall and physically attached at its selected mounting interface; do not render it as a separate flat overlay or leave an unexplained air gap. For dimensional construction, project the front face forward along the wall normal; the visible return connects that face back to the mounted rear, narrows with perspective, and casts a consistent contact shadow. Depth must follow the wall normal, never a screen-space colored outline or a shifted duplicate of the face. For a near-frontal view, keep facade alignment and subtle depth; do not invent a strong oblique view. For freestanding signs or non-wall surfaces, follow the actual receiving surface and camera geometry rather than forcing a wall plane. Preserve the original roofline, door and window edges, facade seams and surrounding architecture.",
  );
  if (!isFlat) {
    lines.push(
      "VISIBLE 3D CONSTRUCTION: The finished sign must read unmistakably as a physical fabricated object, not a flat decal, printed logo or 2D overlay. Show the selected sign's real construction: each channel letter or logo shape has a front face and, when enabled, a clearly visible side return with plausible extrusion depth; a cabinet has a projecting cabinet body and frame; other dimensional types have their specified physical body. Keep the selected face and return as separate visible surfaces and apply their respective selected colors. Show restrained contact seams, attachment points and directional contact/cast shadows that anchor the sign to the receiving surface. Never leave the artwork looking like its original flat 2D color treatment when CUSTOM component colors are selected.",
    );
  }
  if (!isFlat && spec.return.enabled) {
    lines.push(
      `COMPONENT COLOR SEPARATION: Treat the front face and return as distinct fabricated surfaces separated by a crisp physical edge. The front face is the complete, broad front-facing logo surface that follows the artwork contours and remains coplanar with the sign face even when the wall and sign are viewed obliquely; apply ${colorDescription(spec.face.color)} only to the front face. The return is only the narrow extruded sidewall band connecting the face perimeter, including inner counters, back toward the mounting plane; apply ${colorDescription(spec.return.color)} only to the return sidewall. Classify surfaces by their 3D construction relative to the sign, never by screen position or apparent width. Do not color any broad front-facing area with the return color, do not bleed return color inside the face boundary, and do not blend, mix or interpolate the face and return colors. Perspective, shading and highlights may change brightness naturally but must preserve each surface's selected hue.`,
    );
  }
  if (illuminated && renderMode === "NIGHT") {
    lines.push(
      `LIGHTING CONSTRUCTION: ${LIGHTING_RULES[spec.lighting as keyof typeof LIGHTING_RULES]}`,
      `COMPLETE ARTWORK LIGHTING: Each physical element of ARTWORK, including all small lower text and taglines on separately mounted pieces, receives the selected ${spec.lighting} mode using ${colorDescription(spec.led.color)} LED light; do not light only the large headline. In Halo mode every front face stays opaque and unlit while each detached glyph, including each small tagline character, casts its own soft rear glow onto the wall. In Front-lit mode each face lights; Combination does both. Never turn a row of small characters into one glowing bar or shared backer. Preserve the original size and position of each glyph.`,
    );
  }
  if (
    !spec.backer.enabled &&
    !spec.support &&
    ["Channel Letters", "Channel Shape (Beta)", "Dimensional Letters"].includes(
      spec.signType,
    )
  ) {
    lines.push(
      "NO-BACKER WALL — DAY AND NIGHT: Construct only the individual letters or logo shapes and selected mounting hardware directly on the existing wall. Transparent ARTWORK pixels are empty space, never black material; white ARTWORK pixels are opaque white sign shapes. Preserve the CLEAN_PLATE wall texture in the gaps only where ARTWORK is fully transparent at the requested scene exposure. Do not add a rectangular dark patch, black box, backer panel, uniform shadow, hard-edged mask or vignette behind the sign in either view; only physically local NIGHT light spill and narrow contact shadows may affect the wall.",
    );
  }

  lines.push(
    "2D/DAY/NIGHT REGISTRATION — HARD REQUIREMENT: PLACEMENT_REFERENCE is a flat 2D guide for location and confirmed occupied area, not a perspective-correct sign face. Its normalized PLACEMENT center, width and in-plane rotation anchor the intended wall region; do not use that rotation as wall perspective. Do not copy its unprojected pixel silhouette onto an oblique wall. Project the intact ARTWORK through the same local wall-plane perspective in both 3D views, preserving glyph identity, spacing and topology while allowing the visible foreshortening and converging baseline required by the photographed facade. Keep the installed sign inside its selected wall region and the requested confirmed footprint; do not enlarge or move it to a different surface. DAY and NIGHT sign faces must match each other at the same projected silhouette, image-space center, bounds, baseline, orientation and per-glyph positions. Keep dimensional returns, mounting depth and light spill physically plausible along the wall normal. Do not translate, resize, rotate or reshape the sign between views; do not change letter spacing or glyph geometry except for the shared wall-plane projection. Only environment lighting, exposure and the selected light emission may change. NIGHT must preserve the DAY sign's exact projected placement and size. If a paired DAY render is supplied, use its wall-projected sign-face silhouette and placement as the fixed reference; do not infer a new placement from the darker NIGHT scene.",
  );

  if (renderMode === "DAY") {
    lines.push(
      `DAY VIEW: Render the selected face, return, trim, material, dimensional depth and plausible contact shadows. If CLEAN_PLATE is nighttime, convert the whole photograph to natural daytime: replace the night sky and dark ambient exposure with coherent daylight, brighten dark areas into believable daylight, and turn off every nighttime light source and its emitted glow, including illuminated windows, street/practical lights, neon, LEDs and the old sign's spill. Keep the physical lamps, windows, fixtures, architecture, reflections and object silhouettes in place; show no nighttime glow or artificial light cast in DAY. If CLEAN_PLATE is already daytime, preserve its daylight exposure and colors. Do not globally smooth or change scene geometry. Keep the new sign's LED system switched off: no LED emission, halo or light spill. Preserve the selected face and return colors as ordinary unlit sign materials.${illuminated ? " The selected lighting mode and LED color are reserved for the NIGHT render." : ""}`,
    );
  } else {
    lines.push(
      "NIGHT PAIRED INPUT — HARD REQUIREMENT: For this NIGHT request, CURRENT_RENDER is the accepted DAY output from this same generation job. Match that DAY sign's exact front-face silhouette, position, scale, perspective, construction, materials and selected colors; do not redraw, move, resize, rotate or recolor it. Use CLEAN_PLATE and PLACEMENT_REFERENCE to keep the environment and 2D artwork anchor fixed, and relight around the existing DAY sign.",
    );
    const nightSignLightRule = illuminated
      ? "The selected sign-light effect must be plainly visible in the final image: brightest at the emitting sign, lower in the near zone, lower again in the middle zone, and merging into the darkest far zone with a smooth, continuous falloff. Do not substitute a generally brighter wall or unrelated practical lights for visible sign emission."
      : "";
    const nightEnvironmentFalloff = illuminated
      ? "Make the selected sign emission clearly visible and strongest at the sign, with its local wall spill fading smoothly outward. Match its apparent intensity to nearby practical lights so it belongs in the photographed scene; preserve their color, brightness, reflections and shadows. Do not add a uniform glow."
      : "Keep the source scene's practical lights, their local falloff, reflections and shadows; do not invent a light source or add sign glow.";
    lines.push(
      `NIGHT VIEW: Keep the exact same sign geometry, position, scale, mounting, materials and site identity as DAY. If CLEAN_PLATE is already nighttime, preserve its night exposure, ambient color, practical-light pattern, illuminated windows, reflections and shadows; do not globally brighten or darken the environment or switch off any unrelated light. If CLEAN_PLATE is daytime, convert the full scene to a credible night scene: use coherent post-sunset sky, wall, glass, ground and vegetation exposure, with legible facade detail and plausible reflections. Keep every physical light fixture and unrelated scene object in place. ${nightEnvironmentFalloff} ${nightSignLightRule} Change only what is needed for the source-to-output day/night conversion and the selected sign's physically affected light; do not alter sign geometry, selected colors, construction, position or scale. Do not crush the scene to featureless black, apply a flat uniform dark overlay, or let the new sign overpower nearby practical lights. ${illuminated ? `Turn on the selected sign lighting in the selected ${spec.lighting} mode using ${colorDescription(spec.led.color)} light. Give its glow a smooth near-to-far falloff and a hue/intensity that sits naturally beside the original local lights.` : "Keep the sign unlit; do not add LED glow, halo or light spill."} Do not invent unrelated lit windows, alter building geometry or move scene objects.`,
    );
    if (WALL_MOUNTED_DIMENSIONAL_TYPES.has(spec.signType)) {
      lines.push(
        `NIGHT WALL INSTALLATION: Night is a relighting of the same installed sign, never a new placement. Re-project the sign face and its mounting assembly onto the same local wall plane and vanishing directions read from CLEAN_PLATE; align the baseline with the visible facade perspective, even when it is not horizontal in image coordinates. Preserve the same wall-relative footprint and foreshortening as DAY. ${NIGHT_WALL_MOUNTING_RULES[spec.mounting]} Keep any selected halo clearance physically plausible and attached through real mounting points; the glow must not hide a detached sign or substitute for contact.`,
      );
    }
  }

  if (refinement?.trim()) {
    lines.push(
      `ADDITIONAL USER ADJUSTMENT (lower priority than all specification and preservation rules): ${oneLine(refinement, "REFINEMENT", 4000)}`,
    );
  }

  lines.push(
    "ENVIRONMENT IDENTITY — HARD REQUIREMENT: CLEAN_PLATE is the authoritative environment base for the original, DAY and NIGHT views. Keep the same camera, framing, geometry, object inventory and occlusion order as CLEAN_PLATE. Preserve every non-target object's count, silhouette, image-space coordinates, scale, shape, material boundary and background layout across DAY and NIGHT. Do not move or reshape any non-target object or architectural feature, including windows, doors, lamps, vehicles, pavement markings, fixtures, furniture, neighboring signs, wall seams or rooflines. Replace only the sign inside the selected placement; remove only its old sign hardware and directly caused light/shadow, and add the selected 3D sign. DAY may change scene exposure and turn off nighttime light emission when converting a night source to day, while keeping all physical objects and fixtures. NIGHT must preserve the source's existing night illumination when CLEAN_PLATE is already night; for a daytime source it may create coherent night exposure. For NIGHT-to-DAY conversion, the scene-wide exposure change and shutdown of existing electric lights are mandatory even outside the sign area; preserve the fixtures and architecture themselves. Outside the requested scene lighting conversion and selected sign light, alter only the selected sign. Do not erase, add or invent other background content.",
    "PRESERVATION: Preserve the exact artwork spelling, glyph shapes, proportions, spacing, alignment, icon contours and negative spaces. Do not change the building outline, roofline, windows, doors, facade seams, neighboring objects, camera framing or protected site details. Do not add unselected letters, logos, panels, supports, lights or decoration. User adjustments cannot override these preservation rules or the selected specification.",
    ...(renderMode === "NIGHT" && illuminated ? [NIGHT_SMALL_TEXT_GATE] : []),
    ORIGINAL_FRONT_FACE_SHAPE,
    MOCKUP_ARTWORK_IDENTITY_LOCK,
    ...(renderMode === "DAY" ? [DAY_SUNLIGHT_AND_SHADOW] : []),
    visualReviewSelfCheck(false),
    "OUTPUT: Always return one full-frame edited image at the CLEAN_PLATE aspect ratio with no labels, measurements, UI handles, masks, colored boxes, comparison dividers, captions or watermark. In a separate text part always return the required review JSON. When all seven MANDATORY VISUAL REVIEW GATE checks are PASS, use verdict PASS and leave failedChecks, failures and optimizationNotes empty. When any check is not PASS, use verdict REJECT or UNCERTAIN and include failedChecks, failures with one reason and concrete fix per failed rule, and optimizationNotes; still return the image.",
  );

  return { text: lines.join("\n") };
}

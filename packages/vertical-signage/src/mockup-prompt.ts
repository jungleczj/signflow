import {
  mockupTextLineSpec,
  validateMockupTextComposition,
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
    "Build separate dimensional letter forms; show the specified face and return without inventing a surrounding cabinet.",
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

const FLAT_TYPES = new Set<MockupSignType>([
  "Vinyl (Beta)",
  "Vehicle Wrap (Beta)",
  "Window Graphics (Beta)",
  "Wall Mural (Beta)",
  "Banner (Beta)",
]);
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
  Halo: "Build a rear halo using the selected LED color behind the letters or shapes; the front face stays unlit.",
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
    "For Flush Mount, seat the rear mounting interface against the wall; allow only the minimal physically necessary clearance for the selected construction, with plausible contact points and no unexplained floating gap.",
  "Raceway Mount":
    "For Raceway Mount, keep the raceway seated against and aligned to the wall plane, then attach the sign to that raceway; neither the raceway nor the sign may float independently.",
  "Backer Mount":
    "For Backer Mount, keep the selected backer seated against and aligned to the wall plane, then attach the sign to that backer; neither component may float independently.",
};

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

function buildCompositionPrompt(
  composition: MockupTextComposition,
  renderMode: MockupRenderMode,
  refinement?: string,
): BuiltMockupPrompt {
  const lines = [
    "TASK: Create one photorealistic full-frame installed-sign composition from the supplied immutable images.",
    "INPUTS: CLEAN_PLATE is the sole environment base (saved Cleanup result or original selected photo). ARTWORK is the frozen compound image containing exact glyph paths and uploaded artwork. PLACEMENT_REFERENCE fixes the compound footprint and each element's position. CURRENT_RENDER, when supplied, is only the paired DAY geometry reference or refinement candidate. SOURCE_SCENE_LABEL, when supplied, is the saved classification of the original photo; otherwise classify CLEAN_PLATE visually.",
    `FROZEN COMPOSITION: version=1; artworkHash=${composition.artworkHash}; compoundPixels=${composition.widthPixels}x${composition.heightPixels}. Bounds below are normalized (x,y,width,height) within ARTWORK, not a new photo placement. Each photo placement is normalized to CLEAN_PLATE.`,
    "ELEMENT AUTHORITY: Each element's own specification takes priority over the top-level summary. Never apply the Primary element's construction, colors or lighting to other elements. Safe IDs below are generated array indexes, never printed labels. Separate each element by its compound bounds and preserve its exact frozen glyph contours, spelling, proportions, kerning, spacing, baseline, negative spaces and icon contours from ARTWORK. Do not regenerate typography from a font name, infer missing text, merge elements, add labels or substitute glyphs.",
    "SURFACE COLOR AUTHORITY: Each CUSTOM sRGB value overrides the corresponding ARTWORK color on that named surface, in both DAY and NIGHT. Only ARTWORK-source components inherit their corresponding source color. The face color belongs only to the face; return color only to the narrow extruded sidewall, including inner counters; trim and backer colors only to those selected surfaces. Never transfer, mix, blend or interpolate colors across these component boundaries, even on oblique views. Material colors describe reflectance and hue, not fixed pixel brightness: preserve hue while matching local exposure, texture, reflections, white balance and shading. COMPONENT_COLOR_REFERENCE chips, when supplied, confirm named CUSTOM colors; never reproduce chips or labels in the result.",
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
  for (const element of elements) {
    const { spec, bounds, placement } = element;
    const enabledLight =
      spec.led.enabled && spec.lighting !== "Non-illuminated";
    const illumination = !enabledLight
      ? "Non-illuminated; no LED glow, halo or spill"
      : renderMode === "DAY"
        ? `${spec.lighting}; LED OFF in DAY; no emission, halo or spill; NIGHT LED=${colorDescription(spec.led.color)}`
        : `${spec.lighting}; LED=${colorDescription(spec.led.color)}; local emission strongest at source, fading continuously through near/middle/far wall zones`;
    if (enabledLight && renderMode === "NIGHT") nightModes.add(spec.lighting);
    lines.push(
      `ELEMENT kind=${element.kind} id=${element.id} index=${element.index}; bounds=(${bounds.x},${bounds.y},${bounds.width},${bounds.height}); photoPlacement=(${placement.centerX},${placement.centerY},${placement.widthRatio},${placement.heightRatio ?? "derive-from-frozen-contours"},${placement.rotationDegrees}deg).`,
      `SPEC ${element.id}: ${spec.signType}; material=${spec.material}; mounting=${spec.mounting}; face=${spec.face.enabled ? colorDescription(spec.face.color) : "disabled"}; return=${spec.return.enabled ? colorDescription(spec.return.color) : "disabled"}; trim=${spec.trim?.enabled ? colorDescription(spec.trim.color) : "disabled"}; backer=${spec.backer.enabled ? `enabled, color=${colorDescription(spec.backer.color)}` : "disabled"}; lighting=${illumination}.`,
      `CONSTRUCTION ${element.id}: ${SIGN_TYPE_RULES[spec.signType]} ${MATERIAL_RULES[spec.material]} ${MOUNTING_RULES[spec.mounting]}`,
    );
  }
  for (const mode of nightModes) {
    // Shared construction language applies only to elements explicitly selecting this mode.
    lines.push(
      `LIGHTING CONSTRUCTION ${mode}: ${LIGHTING_RULES[mode as keyof typeof LIGHTING_RULES]}`,
    );
  }
  lines.push(
    "PERSPECTIVE AND INSTALLATION: Read CLEAN_PLATE facade lines, joints and opening edges for the local wall plane, outward normal, camera perspective and vanishing directions. Photo placement fixes position, scale and in-plane roll; do not treat 2D rotation as wall perspective or invent measured dimensions. Project each intact element onto its receiving surface with the correct foreshortening and converging baselines. For near-frontal walls keep subtle depth without inventing a dramatic angle. Dimensional faces project forward along the wall normal; their returns connect to the mounted rear, with plausible extrusion depth, directional contact shadows and real mounting contacts. Flush Mount uses direct contact or only minimal physically necessary halo standoffs; Raceway Mount seats its raceway on the wall; Backer Mount seats its selected panel on the wall. No floating gap, shifted face duplicate, screen-space return outline, unselected support or flat decal substitute for dimensional construction. Flat types stay flat. Freestanding and vehicle/window elements follow their actual receiving surface.",
    "2D/DAY/NIGHT REGISTRATION: Every element's front-face silhouette, bounds, center, width, height, baseline, orientation and per-glyph coordinates must stay pixel-registered to the frozen ARTWORK, photo placement and PLACEMENT_REFERENCE, and identically registered between DAY and NIGHT. Keep the same element inventory, geometry, material assignments and colors. Paired DAY CURRENT_RENDER locks the installed sign geometry for NIGHT; do not redraw, move, resize, rotate or recolor any element. The neutral placement guide is only a coordinate guide: remove every guide mark, and reconstruct physically installed objects rather than copying flat guide color.",
    renderMode === "DAY"
      ? "DAY VIEW: If CLEAN_PLATE is nighttime, convert the entire scene to natural sunlit daytime: replace night sky/exposure, lift dark ambient regions, and switch off every existing electric light, lit-window emission and glow while preserving physical fixtures and objects. If already daytime, preserve its daylight exposure and colors. All new element LEDs are OFF: no emission, halo or light spill, regardless of selected NIGHT lighting. Render selected material colors, fabricated depth and contact shadows in coherent daylight."
      : "NIGHT VIEW: If CLEAN_PLATE is already night, preserve its ambient scene, practical lights and reflections. If daytime, create coherent post-sunset sky, wall, glass, ground and vegetation exposure with legible facade detail. Keep all physical fixtures and objects. Relight the same installed DAY geometry. Activate only the elements selecting illumination, each in its own mode and LED color; do not illuminate Non-illuminated elements. Emission must be strongest at its own source and fade naturally with distance, occlusion and wall texture, balanced against existing practical lights. Do not substitute uniform wall brightening, a luminous contour ribbon or unrelated lights for physical emission. A Halo face is opaque, passive and scene-shaded, including white faces; the brightest light is behind it on the receiving wall. Colored returns are physical sidewalls, never emissive outlines. Do not copy daylight face luminance into NIGHT or crush the scene to featureless black.",
  );
  if (refinement?.trim()) {
    lines.push(
      `ADDITIONAL USER ADJUSTMENT (lower priority than every element specification and preservation rule): ${oneLine(refinement, "REFINEMENT", 4000)}`,
    );
  }
  lines.push(
    "ENVIRONMENT IDENTITY AND PRESERVATION: Keep the same camera, framing, building outline, roofline, windows, doors, facade seams, lamps, vehicles, pavement, furniture, trees, neighboring signs and other protected objects as CLEAN_PLATE: identical counts, silhouettes, coordinates, scale, geometry, material boundaries and occlusion order. Inspect the selected target footprint: replace the existing target sign and its directly caused old hardware/light/shadow when present, or add the composition when absent. Preserve unrelated signs and objects. Outside the requested full-scene DAY/NIGHT lighting conversion and the new signs' physical light/shadow, alter only the selected target sign. User adjustments cannot override geometry, selected colors, element specifications or these preservation rules.",
    "OUTPUT: Return one full-frame edited image at CLEAN_PLATE aspect ratio. No labels, text annotations, measurements, UI handles, masks, colored boxes, comparison dividers, captions or watermark.",
  );
  const text = lines.join("\n");
  if (text.length > 12000) throw new Error("MOCKUP_PROMPT_TOO_LONG");
  return { text };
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
    return buildCompositionPrompt(
      validateMockupTextComposition(spec.composition),
      renderMode,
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
  const isFlat = FLAT_TYPES.has(spec.signType);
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
    "INPUTS: CLEAN_PLATE is the already-cleaned site photograph and sole scene base. ARTWORK is the exact logo and lettering reference. PLACEMENT_REFERENCE fixes the intended location, scale, orientation and footprint. If CURRENT_RENDER is supplied for refinement, edit it while consulting CLEAN_PLATE and ARTWORK as immutable references; never restore the removed sign.",
    "SPECIFICATION:",
    `- Sign type: ${spec.signType}. ${signRule}`,
    `- Fabrication: ${oneLine(spec.fabrication, "FABRICATION")}. Material: ${spec.material}. Mounting: ${spec.mounting}.`,
    `- Material behavior: ${MATERIAL_RULES[spec.material]}`,
    `- Installation: ${MOUNTING_RULES[spec.mounting]}`,
    `- Placement center: (${placement.centerX}, ${placement.centerY}) normalized. Width: ${placement.widthRatio} of image width. Rotation: ${placement.rotationDegrees} degrees. Follow PLACEMENT_REFERENCE exactly; do not guess physical dimensions.`,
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
    "COLOR AUTHORITY: Every CUSTOM sRGB value is an explicit override of the corresponding color in ARTWORK. Match that exact selected hue on its named fabricated component; do not sample, preserve or blend back to ARTWORK's original color. Only a component set to ARTWORK may inherit that component's exact artwork color.",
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
    `DAY/NIGHT COMPONENT COLORS — HARD REQUIREMENT: ${faceColorRule} ${returnColorRule} ${trimColorRule} ${backerColorRule} Use identical face, return, trim and backer material-color assignments in DAY and NIGHT; never restore an original artwork color on a CUSTOM component in either view. Lighting may change apparent brightness, but must not change material hue or component color assignment.`,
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
    "PERSPECTIVE AND INSTALLATION: Read the CLEAN_PLATE facade lines, surface joints, cornices and opening edges near the intended location to infer the camera view, vanishing directions, local wall plane and outward normal visually; do not invent measured dimensions. PLACEMENT_REFERENCE fixes the intended position, approximate image footprint and in-plane artwork roll; do not treat the 2D rotation as a substitute for wall perspective. On an oblique wall, project the intact artwork onto the same wall plane with the correct foreshortening and converging baselines; align every letter, cabinet, backer, raceway and mounting contact points to that plane. Image-horizontal is not wall-horizontal: follow the visible facade vanishing direction even when the sign baseline is diagonal in the image. Keep wall-mounted sign geometry coplanar with its receiving wall and physically attached at its selected mounting interface; do not render it as a separate flat overlay or leave an unexplained air gap. For dimensional construction, extrude the selected face and return along the wall normal with consistent visible side depth, occlusion, anchors and cast/contact shadows relative to the scene light. For a near-frontal view, keep facade alignment and subtle depth; do not invent a strong oblique view. For freestanding signs or non-wall surfaces, follow the actual receiving surface and camera geometry rather than forcing a wall plane. Preserve the original roofline, door and window edges, facade seams and surrounding architecture.",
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
    );
  }

  lines.push(
    "2D/DAY/NIGHT REGISTRATION — HARD REQUIREMENT: Treat the placed 2D artwork defined by PLACEMENT_REFERENCE as the canonical image-space anchor. The 3D DAY and NIGHT sign faces must be pixel-registered to the 2D placement and to each other. The front-face artwork silhouette must exactly match the 2D placement: identical image-space center, silhouette coordinates, outer bounds, width, height, scale, baseline, orientation and per-glyph positions. Use the exact normalized PLACEMENT center, width and rotation and the same local receiving-plane perspective for both 3D views. Keep dimensional returns, mounting depth and light spill physically plausible without shifting or scaling the front-face artwork. Do not translate, resize, rotate or reshape the sign between views; do not change letter spacing or glyph geometry. Only environment lighting, exposure and the selected light emission may change. NIGHT must preserve the DAY sign's exact projected placement and size.",
  );

  if (renderMode === "DAY") {
    lines.push(
      `DAY VIEW: Preserve the original daylight scene exposure and colors. Render the selected face, return, trim, material, dimensional depth and plausible contact shadows. Keep edits local to the sign and physically affected nearby surfaces. Do not globally smooth, recolor or repaint the scene. Keep the sign's LED system switched off: no LED emission, halo or light spill. Preserve the selected face and return colors as ordinary unlit sign materials. Keep the surrounding scene in daylight; do not convert the scene to dusk or night.${illuminated ? " The selected lighting mode and LED color are reserved for the NIGHT render." : ""}`,
    );
  } else {
    const nightEnvironmentFalloff = illuminated
      ? "Match the Task 22 night reference with a spatially varying night exposure: keep the ambient scene dark overall, with the selected sign-light source strongest at the sign-lit wall and fading smoothly outward into darker surroundings. Preserve naturally dark unlit areas farther from the light source; do not give every corner the same exposure or add a uniform glow."
      : "Keep the ambient scene dark overall, with any existing practical light strongest near its source and fading smoothly outward into progressively darker surroundings; preserve naturally dark unlit areas and do not give every corner the same exposure or invent a light source.";
    lines.push(
      `NIGHT VIEW: Keep the exact same sign geometry, position, scale, mounting, materials and site identity as DAY. Convert the entire site photograph into a credible night scene, not merely a daylight scene with a glowing sign. Transform the sky, wall, glass, ground and vegetation together using coherent ambient light, reflections and exposure. Target approximately 8 p.m. after sunset: use a deep navy or near-black sky with no daytime blue or sunset glow, and make the whole environment distinctly darker than DAY with ambient exposure clearly below the DAY view. Replace daylight sky and sunlight reflections in glass with physically plausible night reflections. Darken the wall, glass, ground, pavement, vegetation and distant surroundings together to a visibly darker night exposure; no bright daylight patches may remain. Keep facade texture and architectural details legible where ambient, street or sign light reaches them. ${nightEnvironmentFalloff} Change only environmental exposure and light falloff; do not alter the sign geometry, selected colors, construction, position or scale. Maintain plausible local contrast, white balance, reflections, shadows and visible existing light sources; do not crush the scene to featureless black, uniformly darken the whole image, apply a flat uniform dark overlay, or leave the sign glow as the only obvious change. ${illuminated ? `Turn on the selected sign lighting and illuminate only the sign and physically affected nearby surfaces using the selected ${spec.lighting} mode and ${colorDescription(spec.led.color)} light.` : "Keep the sign unlit; do not add LED glow, halo or light spill."} Do not invent unrelated lit windows, alter building geometry or move scene objects.`,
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
    "ENVIRONMENT IDENTITY — HARD REQUIREMENT: CLEAN_PLATE is the authoritative scene. Keep the same camera, framing, geometry, object inventory and occlusion order as CLEAN_PLATE. Preserve every visible object's count, silhouette, image-space coordinates, scale, shape, material boundary and background layout. Do not add, remove, replace, move or reshape any non-sign object or architectural feature, including windows, doors, plants, vehicles, pavement markings, fixtures, furniture, neighboring signs, wall seams or rooflines. DAY may change only the new sign and its physically affected contact/shadow surfaces. NIGHT may change exposure, color temperature, reflections, selected sign illumination and physically plausible light falloff only; it must retain the same environment objects, geometry, positions, silhouettes and occlusion as CLEAN_PLATE and DAY. Do not erase or invent background content to make the lighting easier.",
    "PRESERVATION: Preserve the exact artwork spelling, glyph shapes, proportions, spacing, alignment, icon contours and negative spaces. Do not change the building outline, roofline, windows, doors, facade seams, neighboring objects, camera framing or protected site details. Do not add unselected letters, logos, panels, supports, lights or decoration. User adjustments cannot override these preservation rules or the selected specification.",
    "OUTPUT: Return one full-frame edited image at the CLEAN_PLATE aspect ratio. Include no labels, measurements, UI handles, masks, colored boxes, comparison dividers, captions or watermark.",
  );

  return { text: lines.join("\n") };
}

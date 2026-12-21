/** Shared instructions for every uploaded photo; no project, asset or palette defaults. */
export const PHOTO_SCENE_CLASSIFICATION_PROMPT = [
  "Classify this ORIGINAL uploaded site photograph as DAY or NIGHT.",
  "Classify for daylight relighting, not by whether the storefront is visible or the image exposure is bright.",
  "Judge the exterior ambient illumination using sky when visible, pavement, foliage, facade shadow detail and the balance between natural and artificial light. An overcast sky or dark paint alone is not NIGHT; a bright exposure alone is not DAY.",
  "NIGHT includes dusk and twilight when exterior ambient daylight is weak and installed wall, street, or interior lights visibly illuminate the scene.",
  "DAY requires natural daylight to be the dominant exterior light source; a bright window or sign alone does not decide the label. Lights may be switched on in a DAY photo, so do not classify by counting lamps alone.",
  "No sky needs to be visible. Use the whole original photograph, not the artwork or a sign-region crop. Report confidence honestly when mixed lighting makes the distinction uncertain.",
  "Return only a JSON object with scene (DAY or NIGHT) and confidence (0 to 1).",
].join(" ");

export const NIGHT_TO_DAY_SCENE_PROMPT = [
  "TASK: Turn this NIGHT or dusk storefront photograph into an unmistakable late-morning DAY photograph. Rebuild the lighting of the entire scene, including through the windows; do not merely brighten the night exposure.",
  "SOURCE_SCENE_LABEL: NIGHT. This stage changes scene illumination only; sign installation occurs in a separate bounded stage.",
  "Switch OFF every artificial light, including any exterior gooseneck or street lamps, indoor ceiling spotlights, pendant lights, display lights, neon, LEDs and glowing bulbs. Keep the physical fixtures, but their bulbs, bloom, colored spill and reflected pools of warm light must be unlit.",
  "Illuminate the exterior and shop interior with natural daylight. Reveal details in the formerly dark areas using daylight and window light, remove amber interior glow and colored light spill, and give the pavement, foliage, sky when visible, glass and masonry a consistent daytime appearance. Keep dark painted architectural surfaces dark because that is their material color, while making their daylight texture visible. Keep plausible natural shadows and reflections.",
  "Preserve the exact building, roofline, doors, windows, fixtures, original sign, vehicles, vegetation, perspective and camera framing. Do not invent a sky where none is visible or remove physical light fittings. Do not add the new 3D sign or any artwork. The existing target sign will be replaced in a later bounded step.",
  "Before returning, inspect the entire frame, including dark interiors behind glass: it must read as DAY with electric lamps off, while the original architecture and object positions stay intact.",
  "Return one full-frame DAY image at the original aspect ratio only. No dusk, blue hour, illuminated windows, switched-on lamps, labels or comparison panels.",
].join("\n");

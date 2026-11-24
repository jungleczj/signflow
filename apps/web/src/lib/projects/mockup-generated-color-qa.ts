import sharp from "sharp";

type ColorQaStatus = "PASS" | "FAIL" | "INDETERMINATE";

export type GeneratedColorQaReason =
  | "IMAGE_INVALID"
  | "PLACEMENT_INVALID"
  | "ARTWORK_MASK_UNRELIABLE"
  | "COMPONENT_COLORS_NOT_SEPARABLE"
  | "FACE_COLOR_MISMATCH"
  | "FACE_COLOR_UNDETERMINED"
  | "RETURN_MASK_REQUIRED"
  | "RETURN_MASK_INVALID"
  | "RETURN_COLOR_MISMATCH"
  | "RETURN_COLOR_UNDETERMINED";

export type GeneratedColorPartQa = Readonly<{
  status: ColorQaStatus;
  reason: GeneratedColorQaReason | null;
  sampledPixels: number;
  matchingFraction: number | null;
}>;

export type GeneratedColorQaResult = Readonly<{
  status: ColorQaStatus;
  face: GeneratedColorPartQa;
  return: GeneratedColorPartQa;
}>;

export type GeneratedColorQaInput = Readonly<{
  generated: Uint8Array;
  artwork: Uint8Array;
  placement: Readonly<{
    left: number;
    top: number;
    width: number;
    height: number;
  }>;
  faceSrgb: string;
  returnSrgb: string;
  /**
   * A full-image binary mask (0 or 1) obtained independently from the
   * generated sign's sidewall segmentation. Artwork alone cannot locate a
   * perspective-dependent 3D return; omitting this mask is indeterminate.
   */
  returnMask?: Uint8Array;
}>;

export type GeneratedFaceColorQaInput = Pick<
  GeneratedColorQaInput,
  "generated" | "artwork" | "placement" | "faceSrgb"
>;

type Decoded = Readonly<{ data: Buffer; width: number; height: number }>;

const MAX_PIXELS = 40_000_000;
const MIN_COMPONENT_PIXELS = 24;
const MAX_CHROMA_DISTANCE = 0.24;

function part(
  status: ColorQaStatus,
  reason: GeneratedColorQaReason | null,
  sampledPixels = 0,
  matchingFraction: number | null = null,
): GeneratedColorPartQa {
  return { status, reason, sampledPixels, matchingFraction };
}

function bothIndeterminate(
  reason: GeneratedColorQaReason,
): GeneratedColorQaResult {
  const unknown = part("INDETERMINATE", reason);
  return { status: "INDETERMINATE", face: unknown, return: unknown };
}

async function decode(bytes: Uint8Array): Promise<Decoded> {
  const image = sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS });
  const metadata = await image.metadata();
  if ((metadata.pages ?? 1) !== 1) throw new Error("IMAGE_INVALID");
  const { data, info } = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (
    info.width < 1 ||
    info.height < 1 ||
    info.width * info.height > MAX_PIXELS ||
    info.channels !== 4 ||
    data.length !== info.width * info.height * 4
  ) {
    throw new Error("IMAGE_INVALID");
  }
  return { data, width: info.width, height: info.height };
}

function chromaticity(hex: string): readonly number[] | null {
  const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
  if (!match) return null;
  const channels = match.slice(1).map((value) => Number.parseInt(value, 16));
  const total = channels.reduce((sum, value) => sum + value, 0);
  const chroma = Math.max(...channels) - Math.min(...channels);
  // Near-black or near-gray material cannot be identified from hue alone.
  if (total < 60 || chroma < 24) return null;
  return channels.map((value) => value / total);
}

function distance(
  actual: readonly number[],
  expected: readonly number[],
): number {
  return actual.reduce(
    (sum, channel, index) => sum + Math.abs(channel - expected[index]!),
    0,
  );
}

function evaluateComponent(
  image: Decoded,
  mask: Uint8Array,
  expected: readonly number[],
  mismatch: GeneratedColorQaReason,
  uncertain: GeneratedColorQaReason,
): GeneratedColorPartQa {
  let selected = 0;
  let colored = 0;
  let matches = 0;
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    if (!mask[pixel]) continue;
    selected += 1;
    const offset = pixel * 4;
    const channels = [
      image.data[offset]!,
      image.data[offset + 1]!,
      image.data[offset + 2]!,
    ];
    const total = channels[0]! + channels[1]! + channels[2]!;
    const chroma = Math.max(...channels) - Math.min(...channels);
    if (total < 60 || chroma < 18 || image.data[offset + 3]! < 245) continue;
    colored += 1;
    if (
      distance(
        channels.map((value) => value / total),
        expected,
      ) <= MAX_CHROMA_DISTANCE
    ) {
      matches += 1;
    }
  }
  // A few conveniently colored pixels cannot certify a mostly uncolored or
  // blown-out component. Such an image needs review, not a PASS.
  if (colored < Math.max(MIN_COMPONENT_PIXELS, Math.ceil(selected * 0.6))) {
    return part("INDETERMINATE", uncertain, colored);
  }
  const matchingFraction = matches / colored;
  if (matchingFraction >= 0.75) {
    return part("PASS", null, colored, matchingFraction);
  }
  if (matchingFraction <= 0.2) {
    return part("FAIL", mismatch, colored, matchingFraction);
  }
  return part("INDETERMINATE", uncertain, colored, matchingFraction);
}

async function faceMaskFromArtwork(
  artwork: Uint8Array,
  image: Decoded,
  placement: GeneratedColorQaInput["placement"],
): Promise<Uint8Array | null> {
  const source = await decode(artwork);
  let transparent = 0;
  let opaque = 0;
  for (let offset = 3; offset < source.data.length; offset += 4) {
    if (source.data[offset]! < 24) transparent += 1;
    if (source.data[offset]! >= 230) opaque += 1;
  }
  const sourcePixels = source.width * source.height;
  if (transparent / sourcePixels < 0.05 || opaque / sourcePixels < 0.05)
    return null;
  const { data, info } = await sharp(artwork)
    .resize(placement.width, placement.height, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== 4) return null;
  const mask = new Uint8Array(image.width * image.height);
  for (let y = 1; y < placement.height - 1; y += 1) {
    for (let x = 1; x < placement.width - 1; x += 1) {
      const index = y * placement.width + x;
      // Use only the interior of the intended front face. Antialiased edges
      // and possible extrusion boundaries are not trustworthy Face samples.
      if (
        data[index * 4 + 3]! < 230 ||
        data[(index - 1) * 4 + 3]! < 230 ||
        data[(index + 1) * 4 + 3]! < 230 ||
        data[(index - placement.width) * 4 + 3]! < 230 ||
        data[(index + placement.width) * 4 + 3]! < 230
      )
        continue;
      mask[(placement.top + y) * image.width + placement.left + x] = 1;
    }
  }
  return mask.some(Boolean) ? mask : null;
}

function validReturnMask(
  mask: Uint8Array | undefined,
  image: Decoded,
  placement: GeneratedColorQaInput["placement"],
  faceMask: Uint8Array,
): boolean {
  if (!mask || mask.length !== image.width * image.height) return false;
  const padding = Math.max(
    2,
    Math.ceil(Math.min(placement.width, placement.height) * 0.15),
  );
  const left = Math.max(0, placement.left - padding);
  const top = Math.max(0, placement.top - padding);
  const right = Math.min(
    image.width,
    placement.left + placement.width + padding,
  );
  const bottom = Math.min(
    image.height,
    placement.top + placement.height + padding,
  );
  let selected = 0;
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    if (mask[pixel] !== 0 && mask[pixel] !== 1) return false;
    if (!mask[pixel]) continue;
    const x = pixel % image.width;
    const y = Math.floor(pixel / image.width);
    if (x < left || x >= right || y < top || y >= bottom || faceMask[pixel]) {
      return false;
    }
    selected += 1;
  }
  return (
    selected >= MIN_COMPONENT_PIXELS &&
    selected < placement.width * placement.height
  );
}

/**
 * Check the visible front face even when a reliable 3D return segmentation is
 * unavailable. An uncertain mask or material hue must not certify a render.
 */
export async function verifyGeneratedFaceColor(
  input: GeneratedFaceColorQaInput,
): Promise<GeneratedColorPartQa> {
  let image: Decoded;
  try {
    image = await decode(input.generated);
  } catch {
    return part("INDETERMINATE", "IMAGE_INVALID");
  }
  const { placement } = input;
  if (
    ![placement.left, placement.top, placement.width, placement.height].every(
      Number.isSafeInteger,
    ) ||
    placement.left < 0 ||
    placement.top < 0 ||
    placement.width < 1 ||
    placement.height < 1 ||
    placement.left + placement.width > image.width ||
    placement.top + placement.height > image.height
  )
    return part("INDETERMINATE", "PLACEMENT_INVALID");
  const faceColor = chromaticity(input.faceSrgb);
  if (!faceColor) return part("INDETERMINATE", "FACE_COLOR_UNDETERMINED");
  let faceMask: Uint8Array | null;
  try {
    faceMask = await faceMaskFromArtwork(input.artwork, image, placement);
  } catch {
    return part("INDETERMINATE", "ARTWORK_MASK_UNRELIABLE");
  }
  if (!faceMask) return part("INDETERMINATE", "ARTWORK_MASK_UNRELIABLE");
  return evaluateComponent(
    image,
    faceMask,
    faceColor,
    "FACE_COLOR_MISMATCH",
    "FACE_COLOR_UNDETERMINED",
  );
}

/**
 * Conservative color QA for a generated dimensional sign. A PASS proves that
 * both named regions have distinguishable selected chromaticities. It does not
 * prove 3D geometry, exact sRGB under scene illumination, or mask provenance.
 */
export async function verifyGeneratedSignColors(
  input: GeneratedColorQaInput,
): Promise<GeneratedColorQaResult> {
  let image: Decoded;
  try {
    image = await decode(input.generated);
  } catch {
    return bothIndeterminate("IMAGE_INVALID");
  }
  const { placement } = input;
  if (
    ![placement.left, placement.top, placement.width, placement.height].every(
      Number.isSafeInteger,
    ) ||
    placement.left < 0 ||
    placement.top < 0 ||
    placement.width < 1 ||
    placement.height < 1 ||
    placement.left + placement.width > image.width ||
    placement.top + placement.height > image.height
  ) {
    return bothIndeterminate("PLACEMENT_INVALID");
  }
  const faceColor = chromaticity(input.faceSrgb);
  const returnColor = chromaticity(input.returnSrgb);
  if (!faceColor || !returnColor || distance(faceColor, returnColor) < 0.3) {
    return bothIndeterminate("COMPONENT_COLORS_NOT_SEPARABLE");
  }
  let faceMask: Uint8Array | null;
  try {
    faceMask = await faceMaskFromArtwork(input.artwork, image, placement);
  } catch {
    return bothIndeterminate("ARTWORK_MASK_UNRELIABLE");
  }
  if (!faceMask) return bothIndeterminate("ARTWORK_MASK_UNRELIABLE");
  const face = evaluateComponent(
    image,
    faceMask,
    faceColor,
    "FACE_COLOR_MISMATCH",
    "FACE_COLOR_UNDETERMINED",
  );
  if (!input.returnMask) {
    return {
      status: face.status === "FAIL" ? "FAIL" : "INDETERMINATE",
      face,
      return: part("INDETERMINATE", "RETURN_MASK_REQUIRED"),
    };
  }
  if (!validReturnMask(input.returnMask, image, placement, faceMask)) {
    return {
      status: face.status === "FAIL" ? "FAIL" : "INDETERMINATE",
      face,
      return: part("INDETERMINATE", "RETURN_MASK_INVALID"),
    };
  }
  const side = evaluateComponent(
    image,
    input.returnMask,
    returnColor,
    "RETURN_COLOR_MISMATCH",
    "RETURN_COLOR_UNDETERMINED",
  );
  return {
    status:
      face.status === "FAIL" || side.status === "FAIL"
        ? "FAIL"
        : face.status === "PASS" && side.status === "PASS"
          ? "PASS"
          : "INDETERMINATE",
    face,
    return: side,
  };
}

import "server-only";

import sharp from "sharp";

type Bounds = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
}>;

type Rect = Readonly<{ left: number; top: number; right: number; bottom: number }>;

const MAX_PIXELS = 40_000_000;
const MAX_SAMPLE_SIDE = 1024;
const DARKENING_THRESHOLD = 18;
const DARK_SIDE_FRACTION = 0.45;

/**
 * Detect a broad, model-painted dark surround on a no-backer NIGHT sign.
 * This compares the same wall pixels before/after generation. It neither
 * alters the candidate nor treats a narrow letter contact shadow as a panel.
 */
export async function hasBroadDarkBackdrop(input: Readonly<{
  base: Uint8Array;
  candidate: Uint8Array;
  bounds: Bounds;
  allowGlobalExposureChange?: boolean;
}>): Promise<boolean> {
  const { bounds } = input;
  if (
    ![bounds.left, bounds.top, bounds.right, bounds.bottom].every(Number.isFinite) ||
    bounds.left < 0 || bounds.top < 0 || bounds.right > 1 || bounds.bottom > 1 ||
    bounds.left >= bounds.right || bounds.top >= bounds.bottom
  ) throw new Error("MOCKUP_SIGN_EDIT_BOUNDS_INVALID");

  const [baseInfo, candidateInfo] = await Promise.all([
    sharp(input.base, { failOn: "error", limitInputPixels: MAX_PIXELS }).metadata(),
    sharp(input.candidate, { failOn: "error", limitInputPixels: MAX_PIXELS }).metadata(),
  ]);
  const width = baseInfo.width;
  const height = baseInfo.height;
  if (!width || !height || candidateInfo.width !== width || candidateInfo.height !== height)
    throw new Error("MOCKUP_SIGN_REGION_DIMENSIONS_INVALID");

  const sampleWidth = Math.min(width, MAX_SAMPLE_SIDE);
  const sampleHeight = Math.min(height, MAX_SAMPLE_SIDE);
  const [base, candidate] = await Promise.all(
    [input.base, input.candidate].map((bytes) =>
      sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS })
        .resize(sampleWidth, sampleHeight, { fit: "fill" })
        .removeAlpha()
        .raw()
        .toBuffer(),
    ),
  );
  const left = Math.floor(bounds.left * sampleWidth);
  const top = Math.floor(bounds.top * sampleHeight);
  const right = Math.ceil(bounds.right * sampleWidth);
  const bottom = Math.ceil(bounds.bottom * sampleHeight);
  const margin = Math.max(4, Math.round(Math.min(right - left, bottom - top) * 0.2));
  const luminanceChange = (x: number, y: number) => {
    const i = (y * sampleWidth + x) * 3;
    return 0.2126 * (base[i]! - candidate[i]!) +
      0.7152 * (base[i + 1]! - candidate[i + 1]!) +
      0.0722 * (base[i + 2]! - candidate[i + 2]!);
  };
  // A full-frame DAY-to-NIGHT relight may darken the entire wall. Compare
  // the sign surround with the far wall, so only *extra local* darkening is
  // treated as an invented backing surface.
  let globalDarkening = 0;
  if (input.allowGlobalExposureChange) {
    const farChanges: number[] = [];
    const guard = Math.max(8, margin * 2);
    for (let y = 0; y < sampleHeight; y += 8) {
      for (let x = 0; x < sampleWidth; x += 8) {
        if (
          x >= left - guard && x < right + guard &&
          y >= top - guard && y < bottom + guard
        ) continue;
        farChanges.push(luminanceChange(x, y));
      }
    }
    if (farChanges.length < 16) return false;
    farChanges.sort((a, b) => a - b);
    globalDarkening = farChanges[Math.floor(farChanges.length / 2)]!;
  }
  const strips: Rect[] = [
    { left, right, top: Math.max(0, top - margin), bottom: top },
    { left, right, top: bottom, bottom: Math.min(sampleHeight, bottom + margin) },
    { left: Math.max(0, left - margin), right: left, top, bottom },
    { left: right, right: Math.min(sampleWidth, right + margin), top, bottom },
  ];
  let darkSides = 0;
  for (const strip of strips) {
    if (strip.right - strip.left < 3 || strip.bottom - strip.top < 3) continue;
    let dark = 0;
    let count = 0;
    for (let y = strip.top; y < strip.bottom; y += 2) {
      for (let x = strip.left; x < strip.right; x += 2) {
        if (luminanceChange(x, y) - globalDarkening >= DARKENING_THRESHOLD) dark += 1;
        count += 1;
      }
    }
    if (count > 0 && dark / count >= DARK_SIDE_FRACTION) darkSides += 1;
  }
  return darkSides >= 2;
}

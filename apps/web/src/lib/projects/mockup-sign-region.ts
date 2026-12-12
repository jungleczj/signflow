import "server-only";

import sharp from "sharp";

export type NormalizedSignBounds = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
}>;

export type SignRegion = Readonly<{
  left: number;
  top: number;
  width: number;
  height: number;
}>;

type PngImage = Readonly<{ bytes: Uint8Array; mimeType: "image/png" }>;

const MAX_PIXELS = 40_000_000;
const CHANGE_THRESHOLD = 12;

function validSize(width: number, height: number): boolean {
  return (
    Number.isSafeInteger(width) &&
    Number.isSafeInteger(height) &&
    width > 0 &&
    height > 0 &&
    width * height <= MAX_PIXELS
  );
}

function regionFor(
  width: number,
  height: number,
  bounds: NormalizedSignBounds,
): SignRegion {
  if (
    !validSize(width, height) ||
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
    throw new Error("MOCKUP_SIGN_REGION_INVALID");

  // Padding admits the extrusion, contact shadow and local spill without
  // handing the model the rest of the photographed environment.
  const padding = Math.max(
    2,
    Math.min(96, Math.round(Math.min(width, height) * 0.05)),
  );
  const left = Math.max(0, Math.floor(bounds.left * width) - padding);
  const top = Math.max(0, Math.floor(bounds.top * height) - padding);
  const right = Math.min(width, Math.ceil(bounds.right * width) + padding);
  const bottom = Math.min(height, Math.ceil(bounds.bottom * height) + padding);
  const baseWidth = right - left;
  const baseHeight = bottom - top;
  // The provider only requests an output aspect ratio when the crop matches
  // one of its supported ratios. Expand the ROI around the target rather than
  // stretching a generated sign or silently accepting an arbitrary crop.
  // Prefer an exact 3:2 pixel crop. The current provider's 3:2 output has a
  // small known dimension discrepancy that normalization can safely trim;
  // extreme wide ratios have produced incompatible output dimensions.
  const canonicalScale = Math.max(
    Math.ceil(baseWidth / 3),
    Math.ceil(baseHeight / 2),
  );
  const canonicalWidth = canonicalScale * 3;
  const canonicalHeight = canonicalScale * 2;
  let chosen: { width: number; height: number; area: number } | null =
    canonicalWidth <= width && canonicalHeight <= height
      ? {
          width: canonicalWidth,
          height: canonicalHeight,
          area: canonicalWidth * canonicalHeight,
        }
      : null;
  const supported = [
    1 / 4,
    9 / 16,
    2 / 3,
    3 / 4,
    1,
    4 / 3,
    3 / 2,
    16 / 9,
    21 / 9,
    4,
  ];
  if (!chosen) {
    for (const ratio of supported) {
      for (
        let candidateHeight = baseHeight;
        candidateHeight <= height;
        candidateHeight += 1
      ) {
        const candidateWidth = Math.round(candidateHeight * ratio);
        if (candidateWidth < baseWidth) continue;
        if (candidateWidth > width) break;
        if (Math.abs(candidateWidth / candidateHeight / ratio - 1) > 0.001)
          continue;
        const area = candidateWidth * candidateHeight;
        if (!chosen || area < chosen.area) {
          chosen = { width: candidateWidth, height: candidateHeight, area };
        }
        break;
      }
    }
  }
  if (!chosen) throw new Error("MOCKUP_SIGN_REGION_ASPECT_UNAVAILABLE");
  const minLeft = Math.max(0, right - chosen.width);
  const maxLeft = Math.min(left, width - chosen.width);
  const minTop = Math.max(0, bottom - chosen.height);
  const maxTop = Math.min(top, height - chosen.height);
  const centeredLeft = Math.round((left + right - chosen.width) / 2);
  const centeredTop = Math.round((top + bottom - chosen.height) / 2);
  return {
    left: Math.max(minLeft, Math.min(maxLeft, centeredLeft)),
    top: Math.max(minTop, Math.min(maxTop, centeredTop)),
    width: chosen.width,
    height: chosen.height,
  };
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

async function png(
  pixels: Uint8Array,
  width: number,
  height: number,
): Promise<PngImage> {
  return {
    bytes: new Uint8Array(
      await sharp(pixels, { raw: { width, height, channels: 3 } })
        .png()
        .toBuffer(),
    ),
    mimeType: "image/png",
  };
}

function cropPixels(
  pixels: Uint8Array,
  imageWidth: number,
  region: SignRegion,
): Buffer {
  const output = Buffer.alloc(region.width * region.height * 3);
  for (let y = 0; y < region.height; y += 1) {
    const source = ((region.top + y) * imageWidth + region.left) * 3;
    pixels
      .subarray(source, source + region.width * 3)
      .forEach((value, index) => {
        output[y * region.width * 3 + index] = value;
      });
  }
  return output;
}

function replaceRegion(
  full: Uint8Array,
  imageWidth: number,
  region: SignRegion,
  patch: Uint8Array,
): Buffer {
  const output = Buffer.from(full);
  for (let y = 0; y < region.height; y += 1) {
    const dest = ((region.top + y) * imageWidth + region.left) * 3;
    output.set(
      patch.subarray(y * region.width * 3, (y + 1) * region.width * 3),
      dest,
    );
  }
  return output;
}

/** Crop the original night photograph and accepted, sign-free DAY scene to one bounded ROI. */
export async function makeSignRegionInputs(
  input: Readonly<{
    sourceWidth: number;
    sourceHeight: number;
    bounds: NormalizedSignBounds;
    cleanPlate: Uint8Array;
    dayScene: Uint8Array;
  }>,
): Promise<
  Readonly<{
    region: SignRegion;
    cleanPlate: PngImage;
    dayScene: PngImage;
  }>
> {
  const region = regionFor(input.sourceWidth, input.sourceHeight, input.bounds);
  const crop = async (bytes: Uint8Array) => {
    const pixels = await rgb(bytes, input.sourceWidth, input.sourceHeight);
    return png(
      cropPixels(pixels, input.sourceWidth, region),
      region.width,
      region.height,
    );
  };
  const [cleanPlate, dayScene] = await Promise.all([
    crop(input.cleanPlate),
    input.dayScene === input.cleanPlate ? null : crop(input.dayScene),
  ]);
  return {
    region,
    cleanPlate,
    dayScene: dayScene ?? { ...cleanPlate, bytes: cleanPlate.bytes.slice() },
  };
}

async function normalizedPatch(
  bytes: Uint8Array,
  region: SignRegion,
): Promise<Buffer> {
  const metadata = await sharp(bytes, {
    failOn: "error",
    limitInputPixels: MAX_PIXELS,
  }).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("MOCKUP_SIGN_PATCH_INVALID");
  const targetRatio = region.width / region.height;
  const actualRatio = metadata.width / metadata.height;
  if (Math.abs(actualRatio / targetRatio - 1) > 0.007)
    throw new Error("MOCKUP_SIGN_PATCH_ASPECT_INVALID");
  return sharp(bytes)
    .resize(region.width, region.height, { fit: "cover" })
    .removeAlpha()
    .raw()
    .toBuffer();
}

function clamp(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/**
 * Assemble DAY from the local model output. For NIGHT, only transfer pixels
 * that differ materially from the accepted, sign-free DAY scene. If the night
 * base may contain an old sign, first replace the entire ROI background with
 * a locally tone-matched DAY scene. That path always requires human review.
 */
export async function mergeSignRegionDayNight(
  input: Readonly<{
    sourceWidth: number;
    sourceHeight: number;
    region: SignRegion;
    dayScene: Uint8Array;
    localDayPatch: Uint8Array;
    nightBase: Uint8Array;
    nightBaseSignFree: boolean;
  }>,
): Promise<
  Readonly<{
    day: PngImage;
    night: PngImage;
    changedPixels: number;
    nightRequiresReview: boolean;
  }>
> {
  const { sourceWidth: width, sourceHeight: height, region } = input;
  if (
    !validSize(width, height) ||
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
  const [dayFull, nightFull, local] = await Promise.all([
    rgb(input.dayScene, width, height),
    rgb(input.nightBase, width, height),
    normalizedPatch(input.localDayPatch, region),
  ]);
  const dayBackground = cropPixels(dayFull, width, region);
  const nightBackground = cropPixels(nightFull, width, region);
  const changed = new Uint8Array(region.width * region.height);
  let changedPixels = 0;
  const border = Math.max(
    1,
    Math.min(3, Math.floor(Math.min(region.width, region.height) / 8)),
  );
  for (let y = 0; y < region.height; y += 1) {
    for (let x = 0; x < region.width; x += 1) {
      const pixel = y * region.width + x;
      const offset = pixel * 3;
      const difference = Math.max(
        Math.abs(local[offset]! - dayBackground[offset]!),
        Math.abs(local[offset + 1]! - dayBackground[offset + 1]!),
        Math.abs(local[offset + 2]! - dayBackground[offset + 2]!),
      );
      if (difference < CHANGE_THRESHOLD) continue;
      if (
        x < border ||
        y < border ||
        x >= region.width - border ||
        y >= region.height - border
      )
        throw new Error("MOCKUP_SIGN_PATCH_TOUCHES_REGION_EDGE");
      changed[pixel] = 1;
      changedPixels += 1;
    }
  }
  if (changedPixels === 0) throw new Error("MOCKUP_SIGN_PATCH_EMPTY");
  if (changedPixels / changed.length > 0.5)
    throw new Error("MOCKUP_SIGN_PATCH_SPILLOVER");

  const nightPatch = Buffer.from(nightBackground);
  if (!input.nightBaseSignFree) {
    // The ROI's outer border is padding around the selected sign. Match its
    // per-channel night/day offset, then feather only inside the ROI boundary.
    const edgeWidth = Math.max(
      1,
      Math.min(8, Math.floor(Math.min(region.width, region.height) / 8)),
    );
    const feather = Math.max(
      1,
      Math.min(12, Math.floor(Math.min(region.width, region.height) / 6)),
    );
    const sums = [0, 0, 0];
    let samples = 0;
    for (let y = 0; y < region.height; y += 1) {
      for (let x = 0; x < region.width; x += 1) {
        if (
          x >= edgeWidth &&
          y >= edgeWidth &&
          x < region.width - edgeWidth &&
          y < region.height - edgeWidth
        )
          continue;
        const offset = (y * region.width + x) * 3;
        for (let channel = 0; channel < 3; channel += 1)
          sums[channel]! +=
            nightBackground[offset + channel]! -
            dayBackground[offset + channel]!;
        samples += 1;
      }
    }
    const offsets = sums.map((sum) => sum / samples);
    for (let y = 0; y < region.height; y += 1) {
      for (let x = 0; x < region.width; x += 1) {
        const distance = Math.min(
          x,
          y,
          region.width - 1 - x,
          region.height - 1 - y,
        );
        const amount = Math.min(1, distance / feather);
        const offset = (y * region.width + x) * 3;
        for (let channel = 0; channel < 3; channel += 1) {
          const matched = clamp(
            dayBackground[offset + channel]! + offsets[channel]!,
          );
          nightPatch[offset + channel] = clamp(
            nightBackground[offset + channel]! * (1 - amount) +
              matched * amount,
          );
        }
      }
    }
  }
  for (let pixel = 0; pixel < changed.length; pixel += 1) {
    if (!changed[pixel]) continue;
    const offset = pixel * 3;
    nightPatch[offset] = local[offset]!;
    nightPatch[offset + 1] = local[offset + 1]!;
    nightPatch[offset + 2] = local[offset + 2]!;
  }
  const [day, night] = await Promise.all([
    png(replaceRegion(dayFull, width, region, local), width, height),
    png(replaceRegion(nightFull, width, region, nightPatch), width, height),
  ]);
  return {
    day,
    night,
    changedPixels,
    nightRequiresReview: !input.nightBaseSignFree,
  };
}

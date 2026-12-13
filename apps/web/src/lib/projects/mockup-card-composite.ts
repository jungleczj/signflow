import "server-only";

import sharp from "sharp";
import type { SignRegion } from "./mockup-sign-region";

const MAX_PIXELS = 40_000_000;

export function regionsOverlap(a: SignRegion, b: SignRegion) {
  return (
    a.left < b.left + b.width &&
    b.left < a.left + a.width &&
    a.top < b.top + b.height &&
    b.top < a.top + a.height
  );
}

async function rgb(bytes: Uint8Array, width: number, height: number) {
  const { data, info } = await sharp(bytes, { limitInputPixels: MAX_PIXELS })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== width || info.height !== height || info.channels !== 3) {
    throw new Error("MOCKUP_CARD_FRAME_INVALID");
  }
  return data;
}

function png(data: Buffer, width: number, height: number) {
  return sharp(data, { raw: { width, height, channels: 3 } })
    .png()
    .toBuffer();
}

export async function changedMockupRegion(
  previous: Uint8Array,
  baseline: Uint8Array,
  width: number,
  height: number,
  within: SignRegion = { left: 0, top: 0, width, height },
): Promise<SignRegion> {
  if (!validRegion(within, width, height))
    throw new Error("MOCKUP_CARD_FRAME_INVALID");
  const [saved, base] = await Promise.all([
    rgb(previous, width, height),
    rgb(baseline, width, height),
  ]);
  let left = width;
  let top = height;
  let right = 0;
  let bottom = 0;
  for (let y = within.top; y < within.top + within.height; y++) {
    for (let x = within.left; x < within.left + within.width; x++) {
      const offset = (y * width + x) * 3;
      if (
        saved[offset] === base[offset] &&
        saved[offset + 1] === base[offset + 1] &&
        saved[offset + 2] === base[offset + 2]
      )
        continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }
  if (left >= right || top >= bottom)
    throw new Error("MOCKUP_SIGN_PATCH_EMPTY");
  return { left, top, width: right - left, height: bottom - top };
}

export async function restoreMockupCardUnderlay(
  previous: Uint8Array,
  width: number,
  height: number,
  region: SignRegion,
  underlay: Uint8Array,
): Promise<Buffer> {
  if (!validRegion(region, width, height))
    throw new Error("MOCKUP_CARD_FRAME_INVALID");
  const [output, patch] = await Promise.all([
    rgb(previous, width, height),
    rgb(underlay, region.width, region.height),
  ]);
  const stride = region.width * 3;
  for (let y = 0; y < region.height; y++) {
    const start = ((region.top + y) * width + region.left) * 3;
    patch.copy(output, start, y * stride, (y + 1) * stride);
  }
  return png(output, width, height);
}

export function validRegion(region: SignRegion, width: number, height: number) {
  return (
    [region.left, region.top, region.width, region.height].every(
      Number.isSafeInteger,
    ) &&
    region.left >= 0 &&
    region.top >= 0 &&
    region.width > 0 &&
    region.height > 0 &&
    region.left + region.width <= width &&
    region.top + region.height <= height
  );
}

/** Publish one card's rendered pixels, with the previous underlay for future edits. */
export async function mergeMockupCard(
  input: Readonly<{
    width: number;
    height: number;
    previous: Uint8Array;
    rendered: Uint8Array;
    nextRegion: SignRegion;
    protectedRegions: readonly SignRegion[];
    replaced?: Readonly<{ region: SignRegion; underlay: Uint8Array }>;
  }>,
): Promise<Readonly<{ image: Buffer; underlay: Buffer }>> {
  const { width, height, nextRegion, replaced } = input;
  const regions = [nextRegion, ...input.protectedRegions];
  if (replaced) regions.push(replaced.region);
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height > MAX_PIXELS ||
    regions.some((region) => !validRegion(region, width, height))
  )
    throw new Error("MOCKUP_CARD_FRAME_INVALID");
  if (
    input.protectedRegions.some(
      (other) =>
        regionsOverlap(other, nextRegion) ||
        (replaced && regionsOverlap(other, replaced.region)),
    )
  ) {
    throw new Error("MOCKUP_CARD_REGION_OVERLAP");
  }

  const [output, rendered] = await Promise.all([
    rgb(input.previous, width, height),
    rgb(input.rendered, width, height),
  ]);
  if (replaced) {
    const { region } = replaced;
    const underlay = await rgb(replaced.underlay, region.width, region.height);
    const stride = region.width * 3;
    for (let y = 0; y < region.height; y++) {
      const start = ((region.top + y) * width + region.left) * 3;
      underlay.copy(output, start, y * stride, (y + 1) * stride);
    }
  }
  const stride = nextRegion.width * 3;
  const underlay = Buffer.alloc(stride * nextRegion.height);
  for (let y = 0; y < nextRegion.height; y++) {
    const start = ((nextRegion.top + y) * width + nextRegion.left) * 3;
    output.copy(underlay, y * stride, start, start + stride);
    rendered.copy(output, start, start, start + stride);
  }
  const [image, savedUnderlay] = await Promise.all([
    png(output, width, height),
    png(underlay, nextRegion.width, nextRegion.height),
  ]);
  return { image, underlay: savedUnderlay };
}

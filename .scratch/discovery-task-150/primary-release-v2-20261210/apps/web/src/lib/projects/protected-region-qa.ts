import sharp from "sharp";

export type ProtectedRegionQaResult = Readonly<{
  accepted: boolean;
  protectedMeanAbsoluteDifference: number;
  protectedChangedPixelRatio: number;
}>;

export async function verifyProtectedPixels(
  input: Readonly<{
    source: Uint8Array;
    output: Uint8Array;
    removeMask: Uint8Array;
  }>,
): Promise<ProtectedRegionQaResult> {
  let decoded;
  try {
    decoded = await Promise.all([
      decodeRgba(input.source),
      decodeRgba(input.output),
      decodeMask(input.removeMask),
    ]);
  } catch {
    return rejected();
  }
  const [source, output, mask] = decoded;
  if (
    source.width !== output.width ||
    source.height !== output.height ||
    source.width !== mask.width ||
    source.height !== mask.height
  ) {
    return rejected();
  }

  let protectedPixels = 0;
  let changedPixels = 0;
  let absoluteDifference = 0;
  for (let pixel = 0; pixel < mask.data.length; pixel += 1) {
    if (mask.data[pixel] === 255) continue;
    protectedPixels += 1;
    const offset = pixel * 4;
    let changed = false;
    for (let channel = 0; channel < 4; channel += 1) {
      const difference = Math.abs(
        source.data[offset + channel] - output.data[offset + channel],
      );
      absoluteDifference += difference;
      if (difference !== 0) changed = true;
    }
    if (changed) changedPixels += 1;
  }
  if (protectedPixels === 0) return rejected();
  const protectedMeanAbsoluteDifference =
    absoluteDifference / (protectedPixels * 4 * 255);
  const protectedChangedPixelRatio = changedPixels / protectedPixels;
  return {
    accepted: changedPixels === 0,
    protectedMeanAbsoluteDifference,
    protectedChangedPixelRatio,
  };
}

async function decodeRgba(bytes: Uint8Array): Promise<
  Readonly<{
    data: Buffer;
    width: number;
    height: number;
  }>
> {
  const image = sharp(bytes, {
    failOn: "error",
    limitInputPixels: 40_000_000,
  });
  const metadata = await image.metadata();
  if ((metadata.pages ?? 1) !== 1) throw new Error("CLEANUP_QA_IMAGE_INVALID");
  const result = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (
    !Number.isSafeInteger(result.info.width) ||
    !Number.isSafeInteger(result.info.height) ||
    result.info.width <= 0 ||
    result.info.height <= 0 ||
    result.info.width * result.info.height > 40_000_000 ||
    result.info.channels !== 4 ||
    result.data.length !== result.info.width * result.info.height * 4
  ) {
    throw new Error("CLEANUP_QA_IMAGE_INVALID");
  }
  return {
    data: result.data,
    width: result.info.width,
    height: result.info.height,
  };
}

async function decodeMask(bytes: Uint8Array): Promise<
  Readonly<{
    data: Buffer;
    width: number;
    height: number;
  }>
> {
  const result = await decodeRgba(bytes);
  const data = Buffer.alloc(result.width * result.height);
  let white = 0;
  for (let pixel = 0; pixel < data.length; pixel += 1) {
    const offset = pixel * 4;
    const value = result.data[offset];
    if (
      (value !== 0 && value !== 255) ||
      result.data[offset + 1] !== value ||
      result.data[offset + 2] !== value ||
      result.data[offset + 3] !== 255
    ) {
      throw new Error("CLEANUP_QA_MASK_INVALID");
    }
    data[pixel] = value;
    if (value === 255) white += 1;
  }
  if (white === 0 || white === data.length)
    throw new Error("CLEANUP_QA_MASK_INVALID");
  return {
    data,
    width: result.width,
    height: result.height,
  };
}

function rejected(): ProtectedRegionQaResult {
  return {
    accepted: false,
    protectedMeanAbsoluteDifference: 1,
    protectedChangedPixelRatio: 1,
  };
}

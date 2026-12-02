import sharp from "sharp";

export const SIGNATURE_MAX_BYTES = 2 * 1024 * 1024;
const SIGNATURE_MIME = new Set(["image/png", "image/jpeg"]);

export function signatureFileIssue(file: File): string | null {
  if (!(file instanceof File) || file.size === 0)
    return "SIGNATURE_FILE_REQUIRED";
  if (file.size > SIGNATURE_MAX_BYTES) return "SIGNATURE_FILE_TOO_LARGE";
  if (!SIGNATURE_MIME.has(file.type)) return "SIGNATURE_FILE_TYPE_INVALID";
  return null;
}

const MAX_INK_SIDE = 1600;
const MIN_INK_PIXELS = 24;
const MIN_INK_RATIO = 0.0002;
const MAX_INK_RATIO = 0.85;
const INK_CONTRAST = 24;

/** 服务端检查签名图不是空白页或整块涂黑；不做身份/笔迹真实性验证。 */
export async function signatureImageHasInk(
  bytes: Uint8Array,
): Promise<boolean> {
  try {
    // Flatten first so transparent PNGs are judged against the white canvas
    // users see in the preview. Keep far more detail than the old 160x80
    // downscale, which averaged thin strokes away and produced false blanks.
    const { data, info } = await sharp(Buffer.from(bytes))
      .rotate()
      .flatten({ background: "#ffffff" })
      .greyscale()
      .resize(MAX_INK_SIDE, MAX_INK_SIDE, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const channels = info.channels;
    const pixelCount = channels > 0 ? Math.floor(data.length / channels) : 0;
    if (!pixelCount) return false;

    // Use the bright end of the histogram as the paper background instead of
    // a fixed亮度阈值：浅灰手写字与白底仍有足够对比度。
    const histogram = new Uint32Array(256);
    for (let index = 0; index < pixelCount; index += 1) {
      histogram[data[index * channels]] += 1;
    }
    const backgroundTarget = pixelCount * 0.95;
    let cumulative = 0;
    let background = 255;
    for (let level = 255; level >= 0; level -= 1) {
      cumulative += histogram[level];
      if (cumulative >= backgroundTarget) {
        background = level;
        break;
      }
    }
    // An all-dark image has no bright paper to compare against.
    if (background < 80) return false;

    let ink = 0;
    for (let index = 0; index < pixelCount; index += 1) {
      if (background - data[index * channels] >= INK_CONTRAST) ink += 1;
    }
    const ratio = ink / pixelCount;
    return (
      ink >= MIN_INK_PIXELS && ratio >= MIN_INK_RATIO && ratio <= MAX_INK_RATIO
    );
  } catch {
    return false;
  }
}

export function bytesToDataUrl(bytes: Uint8Array, contentType: string): string {
  return `data:${contentType};base64,${Buffer.from(bytes).toString("base64")}`;
}

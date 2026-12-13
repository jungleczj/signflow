import sharp from "sharp";
import { MAX_MASK_COVERAGE } from "./contract";
import { boundsFromRegion, inferDirectCleanupRegion } from "./direct-quality";

type LocalizationResult =
  | { accepted: true; bytes: Buffer; changed: number }
  | { accepted: false; reason: "NO_LOCAL_REGION" | "EDIT_TOO_LARGE" | "NO_EFFECTIVE_CHANGE" };

// A foreground letter and its shadow are outliers on opposite sides of
// the underlying paint color. Estimate each channel from the exposed gaps.
function medianColor(pixels: Uint8Array, offsets: number[]): number[] {
  return [0, 1, 2].map((c) => {
    const bins = new Uint32Array(256);
    for (const i of offsets) bins[pixels[i + c]]++;
    let n = 0;
    for (let level = 0; level < bins.length; level++) {
      n += bins[level];
      if (n * 2 >= offsets.length) return level;
    }
    return 0;
  });
}

function distance(pixels: Uint8Array, i: number, color: number[]) {
  return Math.max(
    Math.abs(pixels[i] - color[0]),
    Math.abs(pixels[i + 1] - color[1]),
    Math.abs(pixels[i + 2] - color[2]),
  );
}

function fasciaReference(before: Buffer, after: Buffer, offsets: number[]) {
  const paint = medianColor(before, offsets);
  const fill = medianColor(after, offsets);
  const gaps = offsets.filter(i => distance(before, i, paint) <= 12);
  // Only correct a coherent color cast on a dominant, still visible plane.
  // Textured walls, opaque advertising panels and multiline lighting effects
  // need the model's local reconstruction, not a flat color replacement.
  if (gaps.length < offsets.length * 0.55 ||
      offsets.filter(i => distance(before, i, paint) >= 60).length < offsets.length * 0.03 ||
      offsets.filter(i => distance(after, i, fill) <= 24).length < offsets.length * 0.8)
    return null;
  const baseline = medianColor(before, gaps);
  const proposed = medianColor(after, gaps);
  const cast = proposed.map((value, c) => value - baseline[c]);
  if (Math.max(...cast.map(Math.abs)) > 64 || Math.max(...cast) - Math.min(...cast) > 20)
    return null;
  return { baseline, cast };
}

/**
 * A direct provider sees the full photograph for context. Commit changes
 * only inside separate local edits, starting from original pixels and original
 * opacity. This inferred region is not a user-supplied authorization mask.
 */
export async function localizeDirectEdit(
  source: Uint8Array,
  candidate: Uint8Array,
  width: number,
  height: number,
  initialRemoval: boolean,
): Promise<LocalizationResult> {
  const decode = (bytes: Uint8Array) => sharp(bytes, {
    failOn: "error", limitInputPixels: width * height,
  }).ensureAlpha().raw().toBuffer();
  const [before, after] = await Promise.all([decode(source), decode(candidate)]);
  const region = inferDirectCleanupRegion({ before, after, width, height, groupLetters: true });
  if (!region) return { accepted: false, reason: "NO_LOCAL_REGION" };
  if (region.bboxCoverage > MAX_MASK_COVERAGE) return { accepted: false, reason: "EDIT_TOO_LARGE" };
  let changed = 0;
  const written = new Uint8Array(width * height);
  for (const polygon of region.polygons) {
    const box = boundsFromRegion({ ...region, polygons: [polygon] }, width, height);
    if (!box) continue;
    const sampleStep = Math.max(1, Math.ceil(Math.sqrt(
      (box.right - box.left) * (box.bottom - box.top) / 32768,
    )));
    const samples: number[] = [];
    for (let y = box.top; y < box.bottom; y += sampleStep)
      for (let x = box.left; x < box.right; x += sampleStep)
        samples.push((y * width + x) * 4);
    // A refinement may explicitly ask for a color correction.
    const fascia = initialRemoval ? fasciaReference(before, after, samples) : null;
    for (let y = box.top; y < box.bottom; y++) {
      for (let x = box.left; x < box.right; x++) {
        const i = (y * width + x) * 4;
        if (written[y * width + x]) continue;
        if (before[i + 3] === 0 || after[i + 3] !== before[i + 3]) continue;
        if (fascia && distance(before, i, fascia.baseline) <= 12) continue;
        let delta = 0;
        for (let c = 0; c < 3; c++)
          delta += Math.abs(before[i + c] - after[i + c] + (fascia?.cast[c] ?? 0));
        if (delta < 3 * region.pixelThreshold) continue;
        for (let c = 0; c < 3; c++) {
          before[i + c] = Math.max(0, Math.min(255, after[i + c] - (fascia?.cast[c] ?? 0)));
        }
        changed++;
        written[y * width + x] = 1;
      }
    }
  }
  if (!changed) return { accepted: false, reason: "NO_EFFECTIVE_CHANGE" };
  const bytes = await sharp(before, { raw: { width, height, channels: 4 } }).png().toBuffer();
  return { accepted: true, bytes, changed };
}

import sharp from "sharp";
import type { NormalizedPoint } from "./contract";

/**
 * Deterministic pixel work. Mask rasterisation, compositing and the QA gate are
 * pure functions of the source photo plus server-side polygons: no model can
 * widen the erased region or touch a pixel outside it.
 */

export type MaskedComposite = Readonly<{
  png: Uint8Array;
  /** The composited pixels, RGBA. Kept so scoring need not decode the PNG. */
  rgba: Buffer;
  maskPixels: number;
  outsideMaskDiffPixels: number;
  width: number;
  height: number;
  /** Per-channel offset applied to the reconstruction to match the wall. */
  toneShift: readonly [number, number, number];
  /** How much of the wall's grain was re-sampled into the patch; 0 = none. */
  grainGain: number;
}>;

type Polygon = readonly NormalizedPoint[];
export type EraseQualityScore = Readonly<{
  seamJump: number;
  toneStep: number;
  texture: number;
}>;
export type EraseQualityLimits = Readonly<{
  seamJump: number;
  toneStep: number;
  texture: number;
}>;

function normalizePolygons(input: {
  polygon?: Polygon;
  polygons?: readonly Polygon[];
}): readonly Polygon[] {
  const polygons = input.polygons ?? (input.polygon ? [input.polygon] : []);
  if (
    polygons.length === 0 ||
    polygons.some(
      (polygon) =>
        polygon.length < 3 ||
        polygon.some(
          (point) =>
            !Number.isFinite(point.x) ||
            !Number.isFinite(point.y) ||
            point.x < 0 ||
            point.x > 1 ||
            point.y < 0 ||
            point.y > 1,
        ),
    )
  ) {
    throw new Error("CLEANUP_POLYGON_INVALID");
  }
  return polygons;
}

function maskSvg(
  width: number,
  height: number,
  polygons: readonly Polygon[],
  marginPx = 0,
): Buffer {
  // A centred stroke grows the polygon outward by `marginPx`, which is what
  // removes the halo of paint that sits just outside a detected sign edge.
  const stroke =
    marginPx > 0
      ? ` stroke="white" stroke-width="${marginPx * 2}" stroke-linejoin="round"`
      : "";
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<rect width="100%" height="100%" fill="black"/>` +
      polygons
        .map((polygon) => {
          const points = polygon
            .map((point) => `${point.x * width},${point.y * height}`)
            .join(" ");
          return `<polygon points="${points}" fill="white"${stroke}/>`;
        })
        .join("") +
      `</svg>`,
  );
}

/**
 * Grow the mask by a few pixels so residual paint, shadow and bracket edges
 * just outside the detected outline are erased too. A detection outline hugs
 * the sign's own border — sometimes a little tighter than the border — so
 * without this the last few rows of paint survive as a visible outline.
 *
 * Measured on the storefront photo: the model's box ended ~10 px above the
 * bottom of the sign's shadow, so 1.5% (13 px) still left dashes behind and 2%
 * (17 px) does not. The floor is a single pixel rather than a fixed 6 px so
 * small thumbnails do not get a mask that swallows the whole frame.
 */
export function maskMarginPx(width: number, height: number): number {
  return Math.max(1, Math.min(32, Math.round(Math.min(width, height) * 0.02)));
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/**
 * Alpha for the composite: 255 inside the grown mask, 0 outside it, and a short
 * ramp just inside the boundary.
 *
 * The ramp exists so the reconstruction does not meet the photo on a one-pixel
 * line — a tone step there reads as a line the eye follows, and the generative
 * fill never matches the real wall's brightness exactly. It is kept narrower
 * than the margin that was added (a quarter of it, 1-4 px of blur) so the band
 * it blends is wall on both sides rather than sign paint. Clamping to the binary
 * mask guarantees the ramp can never spill outside, so the QA invariant is
 * untouched.
 */
async function maskAlpha(input: {
  binary: Buffer;
  width: number;
  height: number;
  polygons: readonly Polygon[];
  marginPx: number;
}): Promise<Buffer> {
  const { binary } = input;
  if (input.marginPx <= 0) return binary;
  const sigma = Math.max(1, Math.min(4, Math.round(input.marginPx / 4)));
  const soft = await sharp(
    maskSvg(input.width, input.height, input.polygons, input.marginPx),
  )
    .greyscale()
    .blur(sigma)
    .raw()
    .toBuffer();
  const alpha = Buffer.alloc(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    if (binary[index] <= 127) continue;
    // Blur halves the value on the edge; scaling by 1.5 makes the ramp start at
    // ~75 % instead of 50 %, so the edge is mostly reconstruction and the tone
    // step is still broken over a few pixels.
    alpha[index] = Math.min(255, Math.round(soft[index] * 1.5));
  }
  return alpha;
}

export async function buildMaskPng(input: {
  width: number;
  height: number;
  polygon?: Polygon;
  polygons?: readonly Polygon[];
  marginPx?: number;
}): Promise<Uint8Array> {
  const polygons = normalizePolygons(input);
  const png = await sharp(
    maskSvg(input.width, input.height, polygons, input.marginPx ?? 0),
  )
    .png()
    .toBuffer();
  return new Uint8Array(png);
}

async function maskBitmap(input: {
  width: number;
  height: number;
  polygons: readonly Polygon[];
  marginPx?: number;
}): Promise<Buffer> {
  return sharp(
    maskSvg(input.width, input.height, input.polygons, input.marginPx ?? 0),
  )
    .greyscale()
    .raw()
    .toBuffer();
}

/** Per-channel correction plane: delta = a + b*u + c*v, u/v in 0..1. */
type TonePlane = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
];

function outwardNormal(
  from: NormalizedPoint,
  to: NormalizedPoint,
  centroid: NormalizedPoint,
): readonly [number, number] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  let nx = dy / length;
  let ny = -dx / length;
  const midX = (from.x + to.x) / 2 - centroid.x;
  const midY = (from.y + to.y) / 2 - centroid.y;
  if (midX * nx + midY * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return [nx, ny];
}

function polygonCentroid(polygon: readonly NormalizedPoint[]): NormalizedPoint {
  return {
    x: polygon.reduce((sum, point) => sum + point.x, 0) / polygon.length,
    y: polygon.reduce((sum, point) => sum + point.y, 0) / polygon.length,
  };
}

/**
 * Fit the tone correction the reconstruction needs, from the boundary itself.
 *
 * A generative fill gets the structure right but its colour and brightness are
 * its own: measured on the storefront photo the patch came back 3 to 45
 * luminance units away from the surrounding stucco, which is a visible
 * rectangle no matter how good the texture is.
 *
 * The correction is sampled *along* the boundary — for each of ~160 points,
 * the difference between the untouched photo just outside and the generated
 * pixels just inside — and then fitted as a plane. Two reasons it is fitted
 * rather than averaged:
 *
 *   - an average over the whole ring mixes edges that need opposite
 *     corrections (the strip below the fascia is in shadow, the strip beside it
 *     is sunlit), so a single number over-corrects both;
 *   - a plane also absorbs a gradient mismatch, which is the common case when
 *     the model continues the lighting slightly wrong.
 *
 * Nothing outside the mask is touched, so the QA invariant is unaffected.
 */
function fitTonePlane(input: {
  source: Buffer;
  generated: Buffer;
  width: number;
  height: number;
  polygons: readonly Polygon[];
  marginPx: number;
}): TonePlane {
  const { source, generated, width, height, polygons, marginPx } = input;
  const zero: TonePlane = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  if (marginPx < 1 || polygons.length === 0) return zero;
  // Both samples straddle the mask edge, not the polygon edge. The mask is the
  // polygon grown by `marginPx`, so the generated pixels have to be read a
  // little *outside* the polygon — inside the mask — for the pair to describe
  // the join an eye sees. Reading them inside the polygon instead put the
  // estimate ~2*marginPx away from the boundary, which is why a step survived
  // the correction: on the storefront photo the fill is a little cooler at the
  // top edge than 30 px further in, and the plane was fitted to the wrong place.
  //
  // Half the margin keeps the sample out of the feathered band at the edge
  // (which is part source, part reconstruction) while staying close to it.
  const insideMask = Math.max(1, Math.round(marginPx * 0.5));
  const outside = marginPx + 2;
  const rows: { u: number; v: number; delta: [number, number, number] }[] = [];
  const sample = (
    x: number,
    y: number,
    buffer: Buffer,
  ): [number, number, number] => {
    const cx = Math.max(0, Math.min(width - 1, Math.round(x)));
    const cy = Math.max(0, Math.min(height - 1, Math.round(y)));
    const offset = (cy * width + cx) * 4;
    return [buffer[offset], buffer[offset + 1], buffer[offset + 2]];
  };

  for (const polygon of polygons) {
    const centroid = polygonCentroid(polygon);
    for (let edge = 0; edge < polygon.length; edge += 1) {
      const from = polygon[edge];
      const to = polygon[(edge + 1) % polygon.length];
      const [nx, ny] = outwardNormal(from, to, centroid);
      for (let step = 0; step < 40; step += 1) {
        const f = (step + 0.5) / 40;
        const px = (from.x + (to.x - from.x) * f) * width;
        const py = (from.y + (to.y - from.y) * f) * height;
        const outer = sample(px + nx * outside, py + ny * outside, source);
        const inner = sample(
          px + nx * insideMask,
          py + ny * insideMask,
          generated,
        );
        rows.push({
          u: px / width,
          v: py / height,
          delta: [
            outer[0] - inner[0],
            outer[1] - inner[1],
            outer[2] - inner[2],
          ],
        });
      }
    }
  }
  if (rows.length < 4) return zero;

  // Normal equations for a least-squares plane, solved by Cramer's rule.
  const n = rows.length;
  const su = rows.reduce((sum, row) => sum + row.u, 0);
  const sv = rows.reduce((sum, row) => sum + row.v, 0);
  const suu = rows.reduce((sum, row) => sum + row.u * row.u, 0);
  const suv = rows.reduce((sum, row) => sum + row.u * row.v, 0);
  const svv = rows.reduce((sum, row) => sum + row.v * row.v, 0);
  const matrix = [
    [n, su, sv],
    [su, suu, suv],
    [sv, suv, svv],
  ];
  const det = determinant(matrix);
  const clampPlane = (value: number) => Math.max(-70, Math.min(70, value));

  return [0, 1, 2].map((channel) => {
    const sd = rows.reduce((sum, row) => sum + row.delta[channel], 0);
    const sdu = rows.reduce((sum, row) => sum + row.delta[channel] * row.u, 0);
    const sdv = rows.reduce((sum, row) => sum + row.delta[channel] * row.v, 0);
    if (Math.abs(det) < 1e-9) {
      // Degenerate sampling geometry: fall back to the plain mean.
      return [clampPlane(sd / n), 0, 0] as const;
    }
    return [
      clampPlane(determinant(replaceColumn(matrix, 0, [sd, sdu, sdv])) / det),
      clampPlane(determinant(replaceColumn(matrix, 1, [sd, sdu, sdv])) / det),
      clampPlane(determinant(replaceColumn(matrix, 2, [sd, sdu, sdv])) / det),
    ] as const;
  }) as unknown as TonePlane;
}

function determinant(matrix: readonly (readonly number[])[]): number {
  return (
    matrix[0][0] * (matrix[1][1] * matrix[2][2] - matrix[1][2] * matrix[2][1]) -
    matrix[0][1] * (matrix[1][0] * matrix[2][2] - matrix[1][2] * matrix[2][0]) +
    matrix[0][2] * (matrix[1][0] * matrix[2][1] - matrix[1][1] * matrix[2][0])
  );
}

function replaceColumn(
  matrix: readonly (readonly number[])[],
  column: number,
  values: readonly number[],
): readonly (readonly number[])[] {
  return matrix.map((row, index) =>
    row.map((value, position) => (position === column ? values[index] : value)),
  );
}

/**
 * Give the reconstruction the wall's own grain.
 *
 * Tone is not the only thing that makes a fill visible. Measured on the
 * storefront photo, several prompts produced a patch that matched the stucco's
 * brightness exactly and still read as a rectangle, because the stucco has
 * relief and the reconstruction was smooth: a texture ratio of 0.1 against the
 * wall beside it. No amount of tone correction removes that, and asking the
 * model again is a coin flip.
 *
 * So the wall supplies its own texture. The high-frequency residual of the photo
 * (pixel minus a blurred copy of itself) is collected from the ring immediately
 * outside the mask, and re-sampled into the masked area at a deterministic
 * pseudo-random offset per pixel. Re-sampling the real wall means the added
 * detail has the right spectrum and the right colour correlation rather than
 * being white noise, and picking the sample by hash rather than by position
 * means it does not repeat or tile.
 *
 * It is self-limiting: the amplitude is chosen so the patch's relief is brought
 * *up to* the wall's, never past it, and a patch that is already as textured as
 * the wall gets nothing added.
 */
async function matchGrain(input: {
  source: Buffer;
  generated: Buffer;
  width: number;
  height: number;
  polygons: readonly Polygon[];
  marginPx: number;
  mask: Buffer;
}): Promise<Readonly<{ pool: Float32Array; gain: number }>> {
  const { source, generated, width, height, polygons, marginPx, mask } = input;
  const empty = { pool: new Float32Array(0), gain: 0 };
  if (marginPx < 1 || polygons.length === 0) return empty;

  // 1.6 px is the scale of stucco grain; larger would smear it into shading.
  const sigma = 1.6;
  const [smoothSource, smoothFill] = await Promise.all([
    sharp(source, { raw: { width, height, channels: 4 } })
      .blur(sigma)
      .raw()
      .toBuffer(),
    sharp(generated, { raw: { width, height, channels: 4 } })
      .blur(sigma)
      .raw()
      .toBuffer(),
  ]);

  const offsets = [2, 4, 6, 8].map((step) => marginPx + step);
  const pool: number[] = [];
  const wallLuma: number[] = [];
  for (const polygon of polygons) {
    const centroid = polygonCentroid(polygon);
    for (let edge = 0; edge < polygon.length; edge += 1) {
      const from = polygon[edge];
      const to = polygon[(edge + 1) % polygon.length];
      const [nx, ny] = outwardNormal(from, to, centroid);
      for (let step = 0; step < 40; step += 1) {
        const f = (step + 0.5) / 40;
        const px = (from.x + (to.x - from.x) * f) * width;
        const py = (from.y + (to.y - from.y) * f) * height;
        for (const distance of offsets) {
          const x = Math.round(px + nx * distance);
          const y = Math.round(py + ny * distance);
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          const offset = (y * width + x) * 4;
          const residual: readonly [number, number, number] = [
            source[offset] - smoothSource[offset],
            source[offset + 1] - smoothSource[offset + 1],
            source[offset + 2] - smoothSource[offset + 2],
          ];
          pool.push(residual[0], residual[1], residual[2]);
          wallLuma.push(
            residual[0] * 0.2126 + residual[1] * 0.7152 + residual[2] * 0.0722,
          );
        }
      }
    }
  }
  const samples = wallLuma.length;
  if (samples < 40) return empty;

  // The reconstruction's own relief, sampled inside the mask. Pixels within a
  // few of the boundary are skipped: the mask is dilated past the sign, so its
  // outer band is real wall, and counting that as "the patch's texture" would
  // make a perfectly flat fill look textured and suppress the correction.
  const patchLuma: number[] = [];
  const interior = (x: number, y: number) =>
    x >= 3 &&
    y >= 3 &&
    x < width - 3 &&
    y < height - 3 &&
    mask[(y - 3) * width + x] > 127 &&
    mask[(y + 3) * width + x] > 127 &&
    mask[y * width + x - 3] > 127 &&
    mask[y * width + x + 3] > 127;
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    if (mask[pixel] <= 127) continue;
    if (pixel % 3 !== 0) continue;
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    if (!interior(x, y)) continue;
    const offset = pixel * 4;
    const luma =
      generated[offset] * 0.2126 +
      generated[offset + 1] * 0.7152 +
      generated[offset + 2] * 0.0722;
    const smoothLuma =
      smoothFill[offset] * 0.2126 +
      smoothFill[offset + 1] * 0.7152 +
      smoothFill[offset + 2] * 0.0722;
    patchLuma.push(luma - smoothLuma);
  }
  if (patchLuma.length < 20) return empty;

  const wall = deviation(wallLuma);
  const patch = deviation(patchLuma);
  if (wall < 0.4) return empty;
  // Bring the patch up to 90 % of the wall's relief and stop: past that, adding
  // detail would be inventing texture the photo does not have.
  const target = wall * 0.9;
  if (patch >= target) return empty;
  const gain = Math.min(1, Math.sqrt(1 - (patch / target) ** 2));

  return { pool: Float32Array.from(pool), gain };
}

/** Deterministic per-pixel index into the grain pool: no tiling, no repetition. */
function hashPixel(x: number, y: number): number {
  let hash = (x * 374761393 + y * 668265263) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return (hash ^ (hash >>> 16)) >>> 0;
}

/**
 * Replace only masked pixels. Everything outside the mask is copied from the
 * source byte-for-byte, and the returned diff count is what the QA gate asserts.
 */
export async function compositeMasked(input: {
  source: Uint8Array;
  fill: Uint8Array;
  width: number;
  height: number;
  polygon?: Polygon;
  polygons?: readonly Polygon[];
  marginPx?: number;
}): Promise<MaskedComposite> {
  const polygons = normalizePolygons(input);
  const original = await sharp(input.source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (
    original.info.width !== input.width ||
    original.info.height !== input.height
  ) {
    throw new Error("CLEANUP_SOURCE_DIMENSIONS_CHANGED");
  }
  const generated = await sharp(input.fill)
    .resize(input.width, input.height, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const marginPx = input.marginPx ?? 0;
  const mask = await maskBitmap({ ...input, polygons, marginPx });
  const alpha = await maskAlpha({
    binary: mask,
    width: input.width,
    height: input.height,
    polygons,
    marginPx,
  });
  const grain = await matchGrain({
    source: original.data,
    generated,
    width: input.width,
    height: input.height,
    polygons,
    marginPx,
    mask,
  });
  const plane = fitTonePlane({
    source: original.data,
    generated,
    width: input.width,
    height: input.height,
    polygons,
    marginPx,
  });
  // The plane's value at the centre of the frame: a single number to report.
  const shift: readonly [number, number, number] = [
    plane[0][0] + plane[0][1] * 0.5 + plane[0][2] * 0.5,
    plane[1][0] + plane[1][1] * 0.5 + plane[1][2] * 0.5,
    plane[2][0] + plane[2][1] * 0.5 + plane[2][2] * 0.5,
  ];

  const out = Buffer.from(original.data);
  const source = original.data;
  const grainSamples = grain.pool.length / 3;
  let maskPixels = 0;
  let outsideMaskDiffPixels = 0;
  for (
    let offset = 0, pixel = 0;
    offset < out.length;
    offset += 4, pixel += 1
  ) {
    if (mask[pixel] > 127) {
      maskPixels += 1;
      const weight = alpha[pixel] / 255;
      const u = (pixel % input.width) / input.width;
      const v = Math.floor(pixel / input.width) / input.height;
      let textureR = 0;
      let textureG = 0;
      let textureB = 0;
      if (grainSamples > 0) {
        const slot =
          (hashPixel(pixel % input.width, Math.floor(pixel / input.width)) %
            grainSamples) *
          3;
        textureR = grain.pool[slot] * grain.gain;
        textureG = grain.pool[slot + 1] * grain.gain;
        textureB = grain.pool[slot + 2] * grain.gain;
      }
      const fillR =
        generated[offset] +
        plane[0][0] +
        plane[0][1] * u +
        plane[0][2] * v +
        textureR;
      const fillG =
        generated[offset + 1] +
        plane[1][0] +
        plane[1][1] * u +
        plane[1][2] * v +
        textureG;
      const fillB =
        generated[offset + 2] +
        plane[2][0] +
        plane[2][1] * u +
        plane[2][2] * v +
        textureB;
      if (weight >= 1) {
        out[offset] = clampByte(fillR);
        out[offset + 1] = clampByte(fillG);
        out[offset + 2] = clampByte(fillB);
      } else {
        // Inside the mask only: blend the reconstruction towards the source at
        // the boundary so the join has no visible line. Never outside.
        const keep = 1 - weight;
        out[offset] = clampByte(fillR * weight + source[offset] * keep);
        out[offset + 1] = clampByte(fillG * weight + source[offset + 1] * keep);
        out[offset + 2] = clampByte(fillB * weight + source[offset + 2] * keep);
      }
      out[offset + 3] = 255;
      continue;
    }
    if (
      out[offset] !== source[offset] ||
      out[offset + 1] !== source[offset + 1] ||
      out[offset + 2] !== source[offset + 2] ||
      out[offset + 3] !== source[offset + 3]
    ) {
      outsideMaskDiffPixels += 1;
    }
  }

  const png = await sharp(out, {
    raw: { width: input.width, height: input.height, channels: 4 },
  })
    .png()
    .toBuffer();
  return {
    png: new Uint8Array(png),
    rgba: out,
    maskPixels,
    outsideMaskDiffPixels,
    width: input.width,
    height: input.height,
    toneShift: shift,
    grainGain: grain.gain,
  };
}

/**
 * How visible is the join?
 *
 * The QA gate already proves that nothing outside the mask changed; this
 * measures the opposite failure — the erase being complete but the patch still
 * reading as a rectangle. It walks the boundary along its outward normal and
 * samples luminance from 10 px inside to 10 px outside:
 *
 *   seamJump  mean absolute step across the boundary, in 0-255 units. This is
 *             what an edge looks like.
 *   toneStep  signed offset between the two sides. A systematic offset is a
 *             faded rectangle even when there is no hard edge.
 *   texture   relief just inside over relief just outside. A fill that is much
 *             smoother than the wall reads as a patch at any zoom.
 *
 * It is exported because the pipeline uses it to choose between fill attempts,
 * and because the evaluation harness scores prompts with the same code rather
 * than its own copy.
 */
export function scoreErase(input: {
  rgba: Buffer | Uint8Array;
  width: number;
  height: number;
  polygon?: readonly NormalizedPoint[];
  polygons?: readonly (readonly NormalizedPoint[])[];
  marginPx: number;
}): EraseQualityScore {
  const { rgba, width, height, marginPx } = input;
  const polygons = normalizePolygons(input);
  const pixelLuma = (pixel: number) => {
    const offset = pixel * 4;
    return (
      rgba[offset] * 0.2126 +
      rgba[offset + 1] * 0.7152 +
      rgba[offset + 2] * 0.0722
    );
  };
  const at = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(width - 1, x));
    const cy = Math.max(0, Math.min(height - 1, y));
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    const x1 = Math.min(width - 1, x0 + 1);
    const y1 = Math.min(height - 1, y0 + 1);
    const fx = cx - x0;
    const fy = cy - y0;
    return (
      pixelLuma(y0 * width + x0) * (1 - fx) * (1 - fy) +
      pixelLuma(y0 * width + x1) * fx * (1 - fy) +
      pixelLuma(y1 * width + x0) * (1 - fx) * fy +
      pixelLuma(y1 * width + x1) * fx * fy
    );
  };

  const jumps: number[] = [];
  const signed: number[] = [];
  const innerRelief: number[] = [];
  const outerRelief: number[] = [];
  const steps: number[] = [];

  for (const polygon of polygons) {
    const centroid = polygonCentroid(polygon);
    for (let edge = 0; edge < polygon.length; edge += 1) {
      const from = polygon[edge];
      const to = polygon[(edge + 1) % polygon.length];
      const [nx, ny] = outwardNormal(from, to, centroid);
      for (let step = 0; step < 60; step += 1) {
        const f = (step + 0.5) / 60;
        const px = (from.x + (to.x - from.x) * f) * width + nx * marginPx;
        const py = (from.y + (to.y - from.y) * f) * height + ny * marginPx;
        const walk = (d: number) => at(px + nx * d, py + ny * d);
        const inside = walk(-1.5);
        const outside = walk(1.5);
        jumps.push(Math.abs(outside - inside));
        signed.push(inside - outside);
        const inner = [walk(-9), walk(-7), walk(-5), walk(-3)];
        const outer = [walk(3), walk(5), walk(7), walk(9)];
        innerRelief.push(deviation(inner));
        outerRelief.push(deviation(outer));
        for (let d = 3; d <= 8; d += 1) {
          steps.push(Math.abs(walk(d + 2) - walk(d)) / 2);
        }
      }
    }
  }

  const mean = (values: readonly number[]) =>
    values.length
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : 0;
  return {
    seamJump: Number(mean(jumps).toFixed(2)),
    toneStep: Number(mean(signed).toFixed(2)),
    texture: Number((mean(innerRelief) / (mean(outerRelief) || 1)).toFixed(2)),
  };
}

export function eraseQualityLimits(
  baseline: EraseQualityScore,
): EraseQualityLimits {
  return {
    seamJump: Math.max(4, baseline.seamJump * 1.3),
    toneStep: 4,
    // A truly smooth source has no measurable relief to reproduce. In that
    // case seam and tone are the meaningful checks; avoid rejecting a flat but
    // visually consistent wall because 0 / 0 was represented as texture 0.
    texture:
      baseline.texture < 0.05
        ? 0
        : Math.min(0.55, Math.max(0.35, baseline.texture * 0.85)),
  };
}

export function eraseQualityAccepted(
  score: EraseQualityScore,
  limits: EraseQualityLimits,
): boolean {
  return (
    score.seamJump < limits.seamJump &&
    Math.abs(score.toneStep) < limits.toneStep &&
    (limits.texture === 0 || score.texture > limits.texture)
  );
}

export function eraseQualityRank(
  score: EraseQualityScore,
  limits: EraseQualityLimits,
): number {
  const flatness = score.texture < limits.texture ? 40 : 0;
  return score.seamJump + Math.abs(score.toneStep) * 0.6 + flatness;
}

function deviation(values: readonly number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length,
  );
}

/**
 * What the photo looks like immediately around the erase region.
 *
 * A generative fill has to guess the colour of the surface it is continuing, and
 * the guess is the single largest source of a visible patch: measured on the
 * storefront photo the reconstruction came back 3 to 45 luminance units away
 * from the stucco beside it. The pixels that answer that question are already in
 * the photo, so they are measured and handed to the model instead of being
 * guessed — the same numbers the compositor later corrects towards.
 *
 * Medians rather than means, because the ring crosses trim lines, an archway and
 * a shadowed strip, and a mean over those is a colour that exists nowhere in the
 * picture.
 */
export type SurfaceSample = Readonly<{
  rgb: readonly [number, number, number];
  luma: number;
  /** Local relief of the ring, in 0-255 luminance units. */
  grain: number;
}>;

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export async function sampleSurroundings(input: {
  source: Uint8Array;
  width: number;
  height: number;
  polygon: readonly NormalizedPoint[];
  marginPx: number;
  /** How far outside the mask to sample. Defaults to 2 % of the short side. */
  bandPx?: number;
}): Promise<SurfaceSample | null> {
  const { width, height, polygon, marginPx } = input;
  if (polygon.length < 3) return null;
  const bandPx =
    input.bandPx ?? Math.max(4, Math.round(Math.min(width, height) * 0.02));
  const decoded = await sharp(input.source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const data = decoded.data;
  if (decoded.info.width !== width || decoded.info.height !== height) {
    return null;
  }

  const centroid = polygonCentroid(polygon);
  const offsets = [0, 1, 2, 3].map(
    (index) => marginPx + 2 + Math.round((bandPx * index) / 3),
  );
  const reds: number[] = [];
  const greens: number[] = [];
  const blues: number[] = [];
  const reliefs: number[] = [];

  const sample = (x: number, y: number) => {
    const cx = Math.round(x);
    const cy = Math.round(y);
    if (cx < 0 || cy < 0 || cx >= width || cy >= height) return null;
    const offset = (cy * width + cx) * 4;
    return [data[offset], data[offset + 1], data[offset + 2]] as const;
  };

  for (let edge = 0; edge < polygon.length; edge += 1) {
    const from = polygon[edge];
    const to = polygon[(edge + 1) % polygon.length];
    const [nx, ny] = outwardNormal(from, to, centroid);
    for (let step = 0; step < 40; step += 1) {
      const f = (step + 0.5) / 40;
      const px = (from.x + (to.x - from.x) * f) * width;
      const py = (from.y + (to.y - from.y) * f) * height;
      const lumas: number[] = [];
      for (const distance of offsets) {
        const pixel = sample(px + nx * distance, py + ny * distance);
        if (!pixel) continue;
        reds.push(pixel[0]);
        greens.push(pixel[1]);
        blues.push(pixel[2]);
        lumas.push(pixel[0] * 0.2126 + pixel[1] * 0.7152 + pixel[2] * 0.0722);
      }
      // Four samples is not enough to describe relief; it is enough to tell a
      // matte wall from a coarse one, which is all the prompt needs.
      if (lumas.length >= 3) reliefs.push(deviation(lumas));
    }
  }
  if (reds.length < 40) return null;

  const rgb: readonly [number, number, number] = [
    Math.round(median(reds)),
    Math.round(median(greens)),
    Math.round(median(blues)),
  ];
  return {
    rgb,
    luma: Number(
      (rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722).toFixed(1),
    ),
    grain: Number(median(reliefs).toFixed(2)),
  };
}

/**
 * Deterministic fill used when no generative provider is available.
 *
 * Each masked pixel blends the nearest visible pixel above and below in its own
 * column, weighted by distance. Vertical gradients continue, horizontal trim
 * lines stay straight, and a short feather hides the patch boundary. This is a
 * real erase that costs nothing and needs no quota, not a placeholder.
 */
export async function fillLocally(input: {
  source: Uint8Array;
  width: number;
  height: number;
  polygon: readonly NormalizedPoint[];
  marginPx?: number;
}): Promise<Uint8Array> {
  const { data, info } = await sharp(input.source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;
  const mask = await maskBitmap({
    ...input,
    polygons: [input.polygon],
    marginPx: input.marginPx ?? 0,
  });
  const inside = (x: number, y: number) => mask[y * width + x] > 127;
  const out = Buffer.from(data);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!inside(x, y)) continue;
      let above = -1;
      for (let distance = 1; y - distance >= 0; distance += 1) {
        if (!inside(x, y - distance)) {
          above = y - distance;
          break;
        }
      }
      let below = -1;
      for (let distance = 1; y + distance < height; distance += 1) {
        if (!inside(x, y + distance)) {
          below = y + distance;
          break;
        }
      }
      if (above < 0 && below < 0) continue;
      const weightAbove = above < 0 ? 0 : 1 / (y - above);
      const weightBelow = below < 0 ? 0 : 1 / (below - y);
      const total = weightAbove + weightBelow || 1;
      const offset = (y * width + x) * channels;
      for (let channel = 0; channel < 3; channel += 1) {
        const top =
          above < 0 ? 0 : data[(above * width + x) * channels + channel];
        const bottom =
          below < 0 ? 0 : data[(below * width + x) * channels + channel];
        out[offset + channel] = Math.round(
          (top * weightAbove + bottom * weightBelow) / total,
        );
      }
      out[offset + 3] = 255;
    }
  }

  // Column interpolation alone leaves visible vertical streaks across a tall
  // sign, because every column repeats its own two boundary pixels. Blurring
  // the filled buffer keeps the low-frequency lighting gradient (which is what
  // a wall actually has) and removes the streaks; the mask still guarantees
  // that not a single pixel outside the sign changes.
  const blurred = await sharp(out, { raw: { width, height, channels } })
    .blur(Math.max(1, Math.min(8, Math.round(Math.min(width, height) / 90))))
    .raw()
    .toBuffer();
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!inside(x, y)) continue;
      const offset = (y * width + x) * channels;
      for (let channel = 0; channel < 3; channel += 1) {
        out[offset + channel] = blurred[offset + channel];
      }
    }
  }

  const png = await sharp(out, {
    raw: { width, height, channels },
  })
    .png()
    .toBuffer();
  return new Uint8Array(png);
}

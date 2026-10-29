import sharp from "sharp";

export type CleanupPoint = Readonly<{ x: number; y: number }>;
export type CleanupPolygon = readonly CleanupPoint[];
export type CleanupMask = Readonly<{
  remove: readonly CleanupPolygon[];
  keep: readonly CleanupPolygon[];
}>;

const MAX_PIXELS = 40_000_000;
const MAX_POLYGONS = 32;
const MAX_POINTS = 256;

export function validateCleanupMask(input: unknown): CleanupMask {
  if (
    !isRecord(input) ||
    !Array.isArray(input.remove) ||
    !Array.isArray(input.keep)
  ) {
    throw new Error("CLEANUP_MASK_INVALID");
  }
  if (input.remove.length + input.keep.length > MAX_POLYGONS) {
    throw new Error("CLEANUP_MASK_INVALID");
  }
  return {
    remove: Array.from(input.remove, validatePolygon),
    keep: Array.from(input.keep, validatePolygon),
  };
}

export async function rasterizeCleanupMask(
  input: Readonly<{
    width: number;
    height: number;
    mask: CleanupMask;
    marginPx?: number;
  }>,
): Promise<Uint8Array> {
  validateDimensions(input.width, input.height);
  const marginPx = input.marginPx ?? 0;
  if (!Number.isSafeInteger(marginPx) || marginPx < 0 || marginPx > 32) {
    throw new Error("CLEANUP_MASK_INVALID");
  }
  const mask = validateCleanupMask(input.mask);
  if (marginPx > 0) {
    const svg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${input.width}" height="${input.height}">` +
        `<rect width="100%" height="100%" fill="black"/>` +
        mask.remove
          .map((polygon) => {
            const points = polygon
              .map(
                (point) => `${point.x * input.width},${point.y * input.height}`,
              )
              .join(" ");
            return `<polygon points="${points}" fill="white" stroke="white" stroke-width="${marginPx * 2}" stroke-linejoin="round"/>`;
          })
          .join("") +
        `</svg>`,
    );
    const expanded = await sharp(svg, { limitInputPixels: MAX_PIXELS })
      .greyscale()
      .raw()
      .toBuffer();
    const data = Buffer.from(expanded);
    for (let index = 0; index < data.length; index += 1)
      data[index] = data[index] >= 128 ? 255 : 0;
    for (const polygon of mask.keep)
      fillPolygon(data, input.width, input.height, polygon, 0, false);
    validateCoverage(data);
    return new Uint8Array(
      await sharp(data, {
        raw: { width: input.width, height: input.height, channels: 1 },
      })
        .png()
        .toBuffer(),
    );
  }
  // Scan along the shorter axis so tall, narrow inputs cannot multiply the
  // bounded polygon edge work by tens of millions of rows.
  const transpose = input.height > input.width;
  const width = transpose ? input.height : input.width;
  const height = transpose ? input.width : input.height;
  const raster = Buffer.alloc(width * height);
  for (const polygon of mask.remove)
    fillPolygon(raster, width, height, polygon, 255, transpose);
  let data = raster;
  for (const polygon of mask.keep)
    fillPolygon(data, width, height, polygon, 0, transpose);
  validateCoverage(data);
  if (transpose) {
    const untransposed = Buffer.alloc(raster.length);
    for (let y = 0; y < input.height; y += 1) {
      for (let x = 0; x < input.width; x += 1) {
        untransposed[y * input.width + x] = data[x * input.height + y];
      }
    }
    data = untransposed;
  }
  return new Uint8Array(
    await sharp(data, {
      raw: { width: input.width, height: input.height, channels: 1 },
    })
      .png()
      .toBuffer(),
  );
}

export async function compositeCleanupResult(
  input: Readonly<{
    sourceBytes: Uint8Array;
    outputBytes: Uint8Array;
    maskBytes: Uint8Array;
  }>,
): Promise<Uint8Array> {
  const [source, output, mask] = await Promise.all([
    decodePixels(input.sourceBytes),
    decodePixels(input.outputBytes),
    decodePixels(input.maskBytes),
  ]);
  if (
    source.width !== output.width ||
    source.height !== output.height ||
    source.width !== mask.width ||
    source.height !== mask.height
  ) {
    throw new Error("CLEANUP_IMAGE_DIMENSIONS_INVALID");
  }
  const allowed = binaryMask(mask.data);
  for (let pixel = 0; pixel < allowed.length; pixel += 1) {
    if (allowed[pixel] !== 255) continue;
    const offset = pixel * 4;
    output.data.copy(source.data, offset, offset, offset + 4);
  }
  return new Uint8Array(
    await sharp(source.data, {
      raw: { width: source.width, height: source.height, channels: 4 },
    })
      .png()
      .toBuffer(),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validatePolygon(input: unknown): CleanupPolygon {
  if (!Array.isArray(input) || input.length < 3 || input.length > MAX_POINTS) {
    throw new Error("CLEANUP_MASK_INVALID");
  }
  const polygon = Array.from(input, (point: unknown): CleanupPoint => {
    if (
      !isRecord(point) ||
      typeof point.x !== "number" ||
      typeof point.y !== "number" ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y) ||
      point.x < 0 ||
      point.x > 1 ||
      point.y < 0 ||
      point.y > 1
    ) {
      throw new Error("CLEANUP_MASK_INVALID");
    }
    return { x: point.x === 0 ? 0 : point.x, y: point.y === 0 ? 0 : point.y };
  });
  let doubleArea = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const a = polygon[index];
    const b = polygon[(index + 1) % polygon.length];
    const c = polygon[(index + 2) % polygon.length];
    if (a.x === b.x && a.y === b.y) throw new Error("CLEANUP_MASK_INVALID");
    if (
      cross(a, b, c) === 0 &&
      (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) <= 0
    ) {
      throw new Error("CLEANUP_MASK_INVALID");
    }
    doubleArea += a.x * b.y - b.x * a.y;
    for (let other = index + 2; other < polygon.length; other += 1) {
      if (index === 0 && other === polygon.length - 1) continue;
      if (
        segmentsIntersect(
          a,
          b,
          polygon[other],
          polygon[(other + 1) % polygon.length],
        )
      ) {
        throw new Error("CLEANUP_MASK_INVALID");
      }
    }
  }
  if (Math.abs(doubleArea) === 0) throw new Error("CLEANUP_MASK_INVALID");
  return polygon;
}

function cross(a: CleanupPoint, b: CleanupPoint, c: CleanupPoint): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a: CleanupPoint, b: CleanupPoint, p: CleanupPoint): boolean {
  return (
    p.x >= Math.min(a.x, b.x) &&
    p.x <= Math.max(a.x, b.x) &&
    p.y >= Math.min(a.y, b.y) &&
    p.y <= Math.max(a.y, b.y)
  );
}

function segmentsIntersect(
  a: CleanupPoint,
  b: CleanupPoint,
  c: CleanupPoint,
  d: CleanupPoint,
): boolean {
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);
  return (
    (abC === 0 && onSegment(a, b, c)) ||
    (abD === 0 && onSegment(a, b, d)) ||
    (cdA === 0 && onSegment(c, d, a)) ||
    (cdB === 0 && onSegment(c, d, b)) ||
    (abC > 0 !== abD > 0 && cdA > 0 !== cdB > 0)
  );
}

function validateDimensions(width: number, height: number): void {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width * height > MAX_PIXELS
  ) {
    throw new Error("CLEANUP_IMAGE_DIMENSIONS_INVALID");
  }
}

function fillPolygon(
  data: Buffer,
  width: number,
  height: number,
  polygon: CleanupPolygon,
  value: number,
  transpose: boolean,
): void {
  const points = polygon.map((point) => ({
    x: (transpose ? point.y : point.x) * width,
    y: (transpose ? point.x : point.y) * height,
  }));
  const start = Math.max(
    0,
    Math.ceil(Math.min(...points.map((point) => point.y)) - 0.5),
  );
  const end = Math.min(
    height,
    Math.ceil(Math.max(...points.map((point) => point.y)) - 0.5),
  );
  for (let row = start; row < end; row += 1) {
    const y = row + 0.5;
    const intersections: number[] = [];
    for (let edge = 0; edge < points.length; edge += 1) {
      const a = points[edge];
      const b = points[(edge + 1) % points.length];
      if (a.y > y === b.y > y) continue;
      intersections.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
    }
    intersections.sort((a, b) => a - b);
    for (let pair = 0; pair + 1 < intersections.length; pair += 2) {
      const left = Math.max(0, Math.ceil(intersections[pair] - 0.5));
      const right = Math.min(width, Math.ceil(intersections[pair + 1] - 0.5));
      if (right > left)
        data.fill(value, row * width + left, row * width + right);
    }
  }
}

function validateCoverage(data: Uint8Array): void {
  let white = 0;
  for (const value of data) if (value === 255) white += 1;
  if (white === 0 || white === data.length)
    throw new Error("CLEANUP_MASK_INVALID");
}

function binaryMask(data: Buffer): Uint8Array {
  const mask = new Uint8Array(data.length / 4);
  for (let pixel = 0; pixel < mask.length; pixel += 1) {
    const offset = pixel * 4;
    const value = data[offset];
    if (
      (value !== 0 && value !== 255) ||
      data[offset + 1] !== value ||
      data[offset + 2] !== value ||
      data[offset + 3] !== 255
    ) {
      throw new Error("CLEANUP_MASK_INVALID");
    }
    mask[pixel] = value;
  }
  validateCoverage(mask);
  return mask;
}

async function decodePixels(
  bytes: Uint8Array,
): Promise<Readonly<{ data: Buffer; width: number; height: number }>> {
  const image = sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS });
  const metadata = await image.metadata();
  validateDimensions(metadata.width ?? 0, metadata.height ?? 0);
  if ((metadata.pages ?? 1) !== 1) throw new Error("CLEANUP_IMAGE_INVALID");
  const result = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  validateDimensions(result.info.width, result.info.height);
  if (
    result.info.channels !== 4 ||
    result.data.length !== result.info.width * result.info.height * 4
  ) {
    throw new Error("CLEANUP_IMAGE_INVALID");
  }
  return {
    data: result.data,
    width: result.info.width,
    height: result.info.height,
  };
}

import { createHash } from "node:crypto";
import sharp from "sharp";

export type SurveyPhotoCrop = { left: number; top: number; width: number; height: number };
export type SurveyPhotoOperation =
  | { kind: "square-up"; straightenDegrees: number; vertical: number; horizontal: number; crop: SurveyPhotoCrop }
  | { kind: "enhance" };
export type SurveyPhotoImage = { bytes: Buffer; width: number; height: number; sha256: string };
export type ProcessedSurveyPhoto = { source: SurveyPhotoImage; output: SurveyPhotoImage & { mimeType: "image/jpeg" } };

type Point = { x: number; y: number };
const MAX_PIXELS = 24_000_000;
const sha256 = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

function assertFiniteRange(value: number, name: string, low: number, high: number): void {
  if (!Number.isFinite(value) || value < low || value > high) {
    throw new Error(`${name} must be a finite number in [${low}, ${high}]`);
  }
}

function validateSquareUp(operation: Extract<SurveyPhotoOperation, { kind: "square-up" }>, width: number, height: number): void {
  assertFiniteRange(operation.straightenDegrees, "straightenDegrees", -45, 45);
  assertFiniteRange(operation.vertical, "vertical", -1, 1);
  assertFiniteRange(operation.horizontal, "horizontal", -1, 1);
  const { crop } = operation;
  assertFiniteRange(crop.left, "crop.left", 0, 1);
  assertFiniteRange(crop.top, "crop.top", 0, 1);
  assertFiniteRange(crop.width, "crop.width", 0, 1);
  assertFiniteRange(crop.height, "crop.height", 0, 1);
  if (crop.width * width < 2 || crop.height * height < 2 || crop.left + crop.width > 1 + 1e-9 || crop.top + crop.height > 1 + 1e-9) {
    throw new Error("crop must stay inside the photo and produce at least 2 × 2 pixels");
  }
}

function sourceQuadrilateral(width: number, height: number, vertical: number, horizontal: number): [Point, Point, Point, Point] {
  const top = Math.max(vertical, 0) * (width - 1) * 0.33;
  const bottom = Math.max(-vertical, 0) * (width - 1) * 0.33;
  const left = Math.max(horizontal, 0) * (height - 1) * 0.33;
  const right = Math.max(-horizontal, 0) * (height - 1) * 0.33;
  const points: [Point, Point, Point, Point] = [
    { x: top, y: left },
    { x: width - 1 - top, y: right },
    { x: width - 1 - bottom, y: height - 1 - right },
    { x: bottom, y: height - 1 - left },
  ];
  const cross = points.map((p, index) => {
    const q = points[(index + 1) % 4];
    const r = points[(index + 2) % 4];
    return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x);
  });
  if (cross.some((value) => value <= (width - 1) * (height - 1) * 0.01)) {
    throw new Error("Square Up controls produce a degenerate perspective quadrilateral");
  }
  return points;
}

// Maps destination rectangle coordinates (u, v) to the four original-image corners.
function homography(points: [Point, Point, Point, Point]): number[] {
  const unit = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const matrix: number[][] = [];
  for (let i = 0; i < 4; i += 1) {
    const [u, v] = unit[i];
    const { x, y } = points[i];
    matrix.push([u, v, 1, 0, 0, 0, -x * u, -x * v, x]);
    matrix.push([0, 0, 0, u, v, 1, -y * u, -y * v, y]);
  }
  for (let col = 0; col < 8; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < 8; row += 1) {
      if (Math.abs(matrix[row][col]) > Math.abs(matrix[pivot][col])) pivot = row;
    }
    if (Math.abs(matrix[pivot][col]) < 1e-10) throw new Error("Degenerate Square Up perspective");
    [matrix[pivot], matrix[col]] = [matrix[col], matrix[pivot]];
    const scale = matrix[col][col];
    for (let j = col; j <= 8; j += 1) matrix[col][j] /= scale;
    for (let row = 0; row < 8; row += 1) {
      if (row === col) continue;
      const factor = matrix[row][col];
      for (let j = col; j <= 8; j += 1) matrix[row][j] -= factor * matrix[col][j];
    }
  }
  return matrix.map((row) => row[8]);
}

function sampleBilinear(input: Buffer, width: number, height: number, x: number, y: number, output: Buffer, offset: number): void {
  if (x < 0 || y < 0 || x > width - 1 || y > height - 1) {
    output.fill(255, offset, offset + 3);
    return;
  }
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const fx = x - x0;
  const fy = y - y0;
  for (let channel = 0; channel < 3; channel += 1) {
    const a = input[(y0 * width + x0) * 3 + channel];
    const b = input[(y0 * width + x1) * 3 + channel];
    const c = input[(y1 * width + x0) * 3 + channel];
    const d = input[(y1 * width + x1) * 3 + channel];
    output[offset + channel] = Math.round((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy);
  }
}

function squareUpPixels(input: Buffer, width: number, height: number, operation: Extract<SurveyPhotoOperation, { kind: "square-up" }>): { pixels: Buffer; width: number; height: number } {
  validateSquareUp(operation, width, height);
  const outWidth = Math.round(width * operation.crop.width);
  const outHeight = Math.round(height * operation.crop.height);
  const output = Buffer.alloc(outWidth * outHeight * 3);
  const coefficients = homography(sourceQuadrilateral(width, height, operation.vertical, operation.horizontal));
  const radians = operation.straightenDegrees * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const centerX = (width - 1) / 2;
  const centerY = (height - 1) / 2;
  for (let y = 0; y < outHeight; y += 1) {
    const v = (operation.crop.top * height + (y + 0.5) * operation.crop.height * height / outHeight - 0.5) / (height - 1);
    for (let x = 0; x < outWidth; x += 1) {
      const u = (operation.crop.left * width + (x + 0.5) * operation.crop.width * width / outWidth - 0.5) / (width - 1);
      const denominator = coefficients[6] * u + coefficients[7] * v + 1;
      if (Math.abs(denominator) < 1e-10) throw new Error("Degenerate Square Up perspective");
      const mappedX = (coefficients[0] * u + coefficients[1] * v + coefficients[2]) / denominator;
      const mappedY = (coefficients[3] * u + coefficients[4] * v + coefficients[5]) / denominator;
      const dx = mappedX - centerX;
      const dy = mappedY - centerY;
      const sourceX = centerX + cosine * dx + sine * dy;
      const sourceY = centerY - sine * dx + cosine * dy;
      sampleBilinear(input, width, height, sourceX, sourceY, output, (y * outWidth + x) * 3);
    }
  }
  return { pixels: output, width: outWidth, height: outHeight };
}

export async function processSurveyPhoto(sourceBytes: Buffer, operation: SurveyPhotoOperation): Promise<ProcessedSurveyPhoto> {
  if (!Buffer.isBuffer(sourceBytes) || sourceBytes.length === 0) throw new Error("Photo source must be a non-empty Buffer");
  const decoded = await sharp(sourceBytes, { limitInputPixels: MAX_PIXELS })
    .rotate()
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = decoded.info;
  if (width < 2 || height < 2 || width * height > MAX_PIXELS || channels !== 3) {
    throw new Error("Photo must decode to a 2 × 2 or larger RGB image within the pixel limit");
  }

  let outputBytes: Buffer;
  let outputWidth = width;
  let outputHeight = height;
  if (operation.kind === "square-up") {
    const transformed = squareUpPixels(decoded.data, width, height, operation);
    outputWidth = transformed.width;
    outputHeight = transformed.height;
    outputBytes = await sharp(transformed.pixels, { raw: { width: outputWidth, height: outputHeight, channels: 3 } })
      .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
      .toBuffer();
  } else if (operation.kind === "enhance") {
    outputBytes = await sharp(decoded.data, { raw: { width, height, channels: 3 } })
      .median(3)
      .sharpen({ sigma: 1 })
      .jpeg({ quality: 90, chromaSubsampling: "4:4:4" })
      .toBuffer();
  } else {
    throw new Error("Unsupported photo processing operation");
  }

  return {
    source: { bytes: sourceBytes, width, height, sha256: sha256(sourceBytes) },
    output: { bytes: outputBytes, width: outputWidth, height: outputHeight, sha256: sha256(outputBytes), mimeType: "image/jpeg" },
  };
}

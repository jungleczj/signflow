import type { NormalizedPoint } from "./contract";

export type DirectCleanupChangedRegion = Readonly<{
  polygons: readonly (readonly NormalizedPoint[])[];
  changedPixelRatio: number;
  bboxCoverage: number;
  pixelThreshold: number;
}>;

export type DirectCleanupBlendIssue =
  | "BOUNDARY_UNMEASURABLE"
  | "LUMINANCE_SEAM"
  | "COLOR_SEAM"
  | "CHROMA_SEAM"
  | "LOCAL_SEAM"
  | "OUTSIDE_CHANGES"
  | "TEXTURE_TOO_FLAT"
  | "TEXTURE_TOO_NOISY";

export type DirectCleanupBlendQuality = Readonly<{
  accepted: boolean;
  issues: readonly DirectCleanupBlendIssue[];
  luminanceSeamP95: number;
  rgbSeamP95: number;
  chromaSeamP95: number;
  meanAbsoluteToneStep: number;
  localSeamMax: number;
  outsideChangedPixelRatio: number;
  textureEnergyRatio: number | null;
  textureAssessment: "COMPARABLE" | "INCONCLUSIVE";
  textureAssessmentReason:
    | "INSUFFICIENT_SAMPLES"
    | "REFERENCE_ENERGY_BELOW_FLOOR"
    | null;
  innerTextureEnergy: number;
  outerTextureEnergy: number;
  innerTextureSampleCount: number;
  outerTextureSampleCount: number;
}>;

type PixelBounds = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
}>;

function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

/**
 * Locate the dominant edit in a full-frame image-model result.
 *
 * Direct Cleanup deliberately does not ask the model for a box or mask. The
 * evaluation harness still needs a deterministic boundary around which it can
 * measure tone, texture and seam continuity, so this compares the original
 * and edited pixels and keeps the largest connected cluster of meaningfully
 * changed tiles. Small full-frame model noise and isolated outliers are
 * ignored. A global rewrite is rejected rather than misreported as a local
 * sign repair.
 */
export function inferDirectCleanupRegion(input: {
  before: Buffer | Uint8Array;
  after: Buffer | Uint8Array;
  width: number;
  height: number;
  groupLetters?: boolean;
}): DirectCleanupChangedRegion | null {
  const { before, after, width, height } = input;
  const expectedLength = width * height * 4;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    before.length !== expectedLength ||
    after.length !== expectedLength
  ) {
    throw new Error("CLEANUP_DIRECT_QUALITY_IMAGE_INVALID");
  }

  const pixelCount = width * height;
  const deltas = new Uint8Array(pixelCount);
  const distribution: number[] = [];
  const sampleStride = Math.max(1, Math.floor(pixelCount / 32_768));
  for (let pixel = 0; pixel < pixelCount; pixel += 1) {
    const offset = pixel * 4;
    const delta = Math.round(
      (Math.abs(before[offset] - after[offset]) +
        Math.abs(before[offset + 1] - after[offset + 1]) +
        Math.abs(before[offset + 2] - after[offset + 2])) /
        3,
    );
    deltas[pixel] = delta;
    if (pixel % sampleStride === 0) distribution.push(delta);
  }

  const backgroundDelta = median(distribution);
  const deviations = distribution.map((value) =>
    Math.abs(value - backgroundDelta),
  );
  const pixelThreshold = Math.min(
    255,
    Math.max(
      10,
      Math.ceil(backgroundDelta + Math.max(6, median(deviations) * 4)),
    ),
  );

  let changedPixels = 0;
  for (const delta of deltas) {
    if (delta >= pixelThreshold) changedPixels += 1;
  }
  const changedPixelRatio = changedPixels / pixelCount;
  if (changedPixels === 0 || changedPixelRatio > 0.6) return null;

  const tileSize = Math.max(4, Math.round(Math.min(width, height) / (input.groupLetters ? 64 : 32)));
  const columns = Math.ceil(width / tileSize);
  const rows = Math.ceil(height / tileSize);
  const active = new Uint8Array(columns * rows);
  const changedByTile = new Uint32Array(columns * rows);
  const removedEdges = new Uint32Array(columns * rows);
  const pixelsByTile = new Uint32Array(columns * rows);

  for (let y = 0; y < height; y += 1) {
    const tileY = Math.floor(y / tileSize);
    for (let x = 0; x < width; x += 1) {
      const tileX = Math.floor(x / tileSize);
      const tile = tileY * columns + tileX;
      pixelsByTile[tile] += 1;
      if (deltas[y * width + x] < pixelThreshold) continue;
      changedByTile[tile] += 1;
      if (!input.groupLetters || !x || !y) continue;
      // Prefer erased strokes to broad, unrelated exposure changes. Count
      // contrast that disappeared in the fill, never new model-created edges.
      const i = (y * width + x) * 4;
      let loss = 0;
      for (let c = i; c < i + 3; c++) {
        loss += Math.abs(before[c] - before[c - 4]) - Math.abs(after[c] - after[c - 4])
          + Math.abs(before[c] - before[c - 4 * width]) - Math.abs(after[c] - after[c - 4 * width]);
      }
      if (loss > 3 * 24) removedEdges[tile]++;
    }
  }
  for (let tile = 0; tile < active.length; tile += 1) {
    if (changedByTile[tile] / pixelsByTile[tile] >= 0.18) active[tile] = 1;
  }

  type Component = {
    id: number;
    changed: number;
    removed: number;
  };
  const visited = new Uint8Array(active.length);
  const tileComponent = new Int32Array(active.length);
  tileComponent.fill(-1);
  const components: Component[] = [];
  for (let start = 0; start < active.length; start += 1) {
    if (!active[start] || visited[start]) continue;
    const queue = [start];
    visited[start] = 1;
    const id = components.length;
    const component: Component = {
      id,
      changed: 0,
      removed: 0,
    };
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const tile = queue[cursor];
      const tileX = tile % columns;
      const tileY = Math.floor(tile / columns);
      tileComponent[tile] = id;
      component.changed += changedByTile[tile];
      component.removed += removedEdges[tile];
      // Spaced lettering gives separate islands on the same baseline.
      // Bridge short horizontal gaps without filling the space between them.
      const reach = input.groupLetters ? 5 : 1;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -reach; dx <= reach; dx += 1) {
          if (dx === 0 && dy === 0) continue;
          const nextX = tileX + dx;
          const nextY = tileY + dy;
          if (nextX < 0 || nextY < 0 || nextX >= columns || nextY >= rows)
            continue;
          const next = nextY * columns + nextX;
          if (!active[next] || visited[next]) continue;
          visited[next] = 1;
          queue.push(next);
        }
      }
    }
    components.push(component);
  }

  const largest = components.sort(
    (left, right) => right.removed - left.removed || right.changed - left.changed,
  )[0];
  if (!largest || largest.changed < Math.max(16, pixelCount * 0.001))
    return null;

  // Separate signs can be far apart. Keep their own boundaries instead of
  // stretching one box across the unchanged building between them. Require
  // disappearing strokes for additional regions so exposure-only outliers
  // cannot authorize an unrelated edit.
  const selected = input.groupLetters && largest.removed > 0
    ? components.filter(component => component.id === largest.id ||
      (component.changed >= Math.max(16, pixelCount * 0.001)
      && component.removed >= Math.max(4, pixelCount * 0.00005)))
    : [largest];
  const boxes = new Map(selected.map(component => [component.id,
    { left: width, top: height, right: 0, bottom: 0 }]));
  for (let y = 0; y < height; y += 1) {
    const tileY = Math.floor(y / tileSize);
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      if (deltas[pixel] < pixelThreshold) continue;
      const tile = tileY * columns + Math.floor(x / tileSize);
      const box = boxes.get(tileComponent[tile]);
      if (!box) continue;
      box.left = Math.min(box.left, x);
      box.top = Math.min(box.top, y);
      box.right = Math.max(box.right, x + 1);
      box.bottom = Math.max(box.bottom, y + 1);
    }
  }
  const valid = [...boxes.values()].filter(box => box.right > box.left && box.bottom > box.top);
  if (!valid.length) return null;
  const bboxCoverage = valid.reduce((area, box) => area + (box.right - box.left) * (box.bottom - box.top), 0) / pixelCount;
  if (bboxCoverage > 0.6) return null;

  const polygons = valid.map(({ left, top, right, bottom }): readonly NormalizedPoint[] => [
    { x: left / width, y: top / height },
    { x: right / width, y: top / height },
    { x: right / width, y: bottom / height },
    { x: left / width, y: bottom / height },
  ]);
  return {
    polygons,
    changedPixelRatio: Number(changedPixelRatio.toFixed(6)),
    bboxCoverage: Number(bboxCoverage.toFixed(6)),
    pixelThreshold,
  };
}

export function boundsFromRegion(
  region: DirectCleanupChangedRegion,
  width: number,
  height: number,
): PixelBounds | null {
  const points = region.polygons.flat();
  if (points.length < 3) return null;
  const left = Math.max(
    0,
    Math.min(
      width,
      Math.round(Math.min(...points.map((point) => point.x)) * width),
    ),
  );
  const top = Math.max(
    0,
    Math.min(
      height,
      Math.round(Math.min(...points.map((point) => point.y)) * height),
    ),
  );
  const right = Math.max(
    0,
    Math.min(
      width,
      Math.round(Math.max(...points.map((point) => point.x)) * width),
    ),
  );
  const bottom = Math.max(
    0,
    Math.min(
      height,
      Math.round(Math.max(...points.map((point) => point.y)) * height),
    ),
  );
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

function percentile(values: readonly number[], fraction: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)];
}

function average(values: readonly number[]): number {
  return values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : 0;
}

function rounded(value: number, places = 2): number {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
}

/**
 * Measure whether a direct full-frame edit joins the surrounding photograph.
 *
 * This deliberately stays separate from the legacy mask scorer. Direct edits
 * have no trusted mask, so the inferred changed-pixel boundary is measured in
 * RGB and chroma as well as luminance. Percentiles keep a short visible seam
 * from disappearing into a perimeter-wide average; the mean absolute tone
 * step cannot cancel a bright edge against a dark one.
 */
export function assessDirectCleanupBlend(input: {
  before: Buffer | Uint8Array;
  after: Buffer | Uint8Array;
  width: number;
  height: number;
  region: DirectCleanupChangedRegion;
}): DirectCleanupBlendQuality {
  const { before, after, width, height, region } = input;
  const expectedLength = width * height * 4;
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    before.length !== expectedLength ||
    after.length !== expectedLength
  ) {
    throw new Error("CLEANUP_DIRECT_QUALITY_IMAGE_INVALID");
  }

  const bounds = boundsFromRegion(region, width, height);
  const issues: DirectCleanupBlendIssue[] = [];
  if (
    !bounds ||
    bounds.left < 1 ||
    bounds.top < 1 ||
    bounds.right >= width ||
    bounds.bottom >= height
  ) {
    issues.push("BOUNDARY_UNMEASURABLE");
  }

  const readable = bounds ?? { left: 0, top: 0, right: 0, bottom: 0 };
  const rgbAt = (x: number, y: number) => {
    const offset = (y * width + x) * 4;
    return [after[offset], after[offset + 1], after[offset + 2]] as const;
  };
  const luma = (rgb: readonly [number, number, number]) =>
    rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  const boundaryEdges: number[][] = [];
  const luminanceSteps: number[] = [];
  const rgbSteps: number[] = [];
  const chromaSteps: number[] = [];
  const addEdge = (
    pairs: readonly (readonly [number, number, number, number])[],
  ) => {
    const edgeRgb: number[] = [];
    for (const [insideX, insideY, outsideX, outsideY] of pairs) {
      const inside = rgbAt(insideX, insideY);
      const outside = rgbAt(outsideX, outsideY);
      const insideLuma = luma(inside);
      const outsideLuma = luma(outside);
      const luminanceStep = Math.abs(insideLuma - outsideLuma);
      const rgbStep = Math.sqrt(
        ((inside[0] - outside[0]) ** 2 +
          (inside[1] - outside[1]) ** 2 +
          (inside[2] - outside[2]) ** 2) /
          3,
      );
      const insideCb = inside[2] - insideLuma;
      const insideCr = inside[0] - insideLuma;
      const outsideCb = outside[2] - outsideLuma;
      const outsideCr = outside[0] - outsideLuma;
      const chromaStep = Math.sqrt(
        ((insideCb - outsideCb) ** 2 + (insideCr - outsideCr) ** 2) / 2,
      );
      luminanceSteps.push(luminanceStep);
      rgbSteps.push(rgbStep);
      chromaSteps.push(chromaStep);
      edgeRgb.push(rgbStep);
    }
    if (edgeRgb.length > 0) boundaryEdges.push(edgeRgb);
  };

  if (!issues.includes("BOUNDARY_UNMEASURABLE")) {
    addEdge(
      Array.from(
        { length: readable.right - readable.left },
        (_, index) =>
          [
            readable.left + index,
            readable.top,
            readable.left + index,
            readable.top - 1,
          ] as const,
      ),
    );
    addEdge(
      Array.from(
        { length: readable.bottom - readable.top },
        (_, index) =>
          [
            readable.right - 1,
            readable.top + index,
            readable.right,
            readable.top + index,
          ] as const,
      ),
    );
    addEdge(
      Array.from(
        { length: readable.right - readable.left },
        (_, index) =>
          [
            readable.right - 1 - index,
            readable.bottom - 1,
            readable.right - 1 - index,
            readable.bottom,
          ] as const,
      ),
    );
    addEdge(
      Array.from(
        { length: readable.bottom - readable.top },
        (_, index) =>
          [
            readable.left,
            readable.bottom - 1 - index,
            readable.left - 1,
            readable.bottom - 1 - index,
          ] as const,
      ),
    );
  }

  const localSeamMax = boundaryEdges.reduce((worst, edge) => {
    const window = Math.max(2, Math.ceil(edge.length * 0.04));
    if (edge.length < window) return Math.max(worst, average(edge));
    for (let start = 0; start <= edge.length - window; start += 1) {
      worst = Math.max(worst, average(edge.slice(start, start + window)));
    }
    return worst;
  }, 0);
  const luminanceSeamP95 = percentile(luminanceSteps, 0.95);
  const rgbSeamP95 = percentile(rgbSteps, 0.95);
  const chromaSeamP95 = percentile(chromaSteps, 0.95);
  const meanAbsoluteToneStep = average(luminanceSteps);

  if (luminanceSeamP95 > 12 || meanAbsoluteToneStep > 5)
    issues.push("LUMINANCE_SEAM");
  if (rgbSeamP95 > 14) issues.push("COLOR_SEAM");
  if (chromaSeamP95 > 10) issues.push("CHROMA_SEAM");
  if (localSeamMax > 18) issues.push("LOCAL_SEAM");

  let outsidePixels = 0;
  let outsideChanged = 0;
  if (bounds) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (
          x >= bounds.left &&
          x < bounds.right &&
          y >= bounds.top &&
          y < bounds.bottom
        )
          continue;
        outsidePixels += 1;
        const offset = (y * width + x) * 4;
        const delta =
          (Math.abs(before[offset] - after[offset]) +
            Math.abs(before[offset + 1] - after[offset + 1]) +
            Math.abs(before[offset + 2] - after[offset + 2])) /
          3;
        if (delta >= region.pixelThreshold) outsideChanged += 1;
      }
    }
  }
  const outsideChangedPixelRatio = outsidePixels
    ? outsideChanged / outsidePixels
    : 1;
  if (outsideChangedPixelRatio > 0.002) issues.push("OUTSIDE_CHANGES");

  const textureEnergy = (x: number, y: number) => {
    const center = luma(rgbAt(x, y));
    return Math.abs(
      center -
        (luma(rgbAt(x - 1, y)) +
          luma(rgbAt(x + 1, y)) +
          luma(rgbAt(x, y - 1)) +
          luma(rgbAt(x, y + 1))) /
          4,
    );
  };
  const innerTexture: number[] = [];
  const outerTexture: number[] = [];
  if (
    bounds &&
    bounds.right - bounds.left >= 8 &&
    bounds.bottom - bounds.top >= 8
  ) {
    for (let y = bounds.top + 2; y < bounds.bottom - 2; y += 1) {
      for (let x = bounds.left + 2; x < bounds.right - 2; x += 1)
        innerTexture.push(textureEnergy(x, y));
    }
    const band = Math.max(
      3,
      Math.min(10, Math.round(Math.min(width, height) * 0.05)),
    );
    for (
      let y = Math.max(1, bounds.top - band);
      y < Math.min(height - 1, bounds.bottom + band);
      y += 1
    ) {
      for (
        let x = Math.max(1, bounds.left - band);
        x < Math.min(width - 1, bounds.right + band);
        x += 1
      ) {
        if (
          x >= bounds.left &&
          x < bounds.right &&
          y >= bounds.top &&
          y < bounds.bottom
        )
          continue;
        outerTexture.push(textureEnergy(x, y));
      }
    }
  }
  const innerEnergy = average(innerTexture);
  const outerEnergy = average(outerTexture);
  const textureAssessmentReason =
    innerTexture.length === 0 || outerTexture.length === 0
      ? "INSUFFICIENT_SAMPLES"
      : outerEnergy < 0.75
        ? "REFERENCE_ENERGY_BELOW_FLOOR"
        : null;
  const textureEnergyRatio =
    textureAssessmentReason === null ? innerEnergy / outerEnergy : null;
  if (textureEnergyRatio !== null && textureEnergyRatio < 0.45)
    issues.push("TEXTURE_TOO_FLAT");
  if (
    (textureEnergyRatio !== null && textureEnergyRatio > 2.2) ||
    (textureEnergyRatio === null && outerEnergy < 0.75 && innerEnergy > 2.5)
  )
    issues.push("TEXTURE_TOO_NOISY");

  return {
    accepted: issues.length === 0,
    issues,
    luminanceSeamP95: rounded(luminanceSeamP95),
    rgbSeamP95: rounded(rgbSeamP95),
    chromaSeamP95: rounded(chromaSeamP95),
    meanAbsoluteToneStep: rounded(meanAbsoluteToneStep),
    localSeamMax: rounded(localSeamMax),
    outsideChangedPixelRatio: rounded(outsideChangedPixelRatio, 6),
    textureEnergyRatio:
      textureEnergyRatio === null ? null : rounded(textureEnergyRatio),
    textureAssessment:
      textureAssessmentReason === null ? "COMPARABLE" : "INCONCLUSIVE",
    textureAssessmentReason,
    innerTextureEnergy: rounded(innerEnergy),
    outerTextureEnergy: rounded(outerEnergy),
    innerTextureSampleCount: innerTexture.length,
    outerTextureSampleCount: outerTexture.length,
  };
}

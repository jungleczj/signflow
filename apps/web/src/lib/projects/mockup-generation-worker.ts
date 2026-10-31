import { createHash } from "node:crypto";
import sharp from "sharp";
import type {
  MockupPromptPlacement,
  MockupPromptSpec,
} from "@signflow/vertical-signage";
import {
  generateMockupImage,
  type MockupModelProfile,
  type MockupProviderImage,
} from "./mockup-generation-provider";
import { logMockupGenerationStage } from "./mockup-generation-http";

export type MockupGenerationClaim = Readonly<{
  jobId: string;
  leaseToken: string;
  organizationId: string;
  projectId: string;
  signId: string;
  photoVersionId: string;
  cleanupVersionId: string;
  artworkVersionId: string;
  cleanPlate: Readonly<{ path: string; hash: string; mimeType: string }>;
  artwork: Readonly<{ path: string; hash: string; mimeType: string }>;
  spec: MockupPromptSpec;
  placement: MockupPromptPlacement;
  dayPrompt: string;
  nightPrompt: string | null;
  profile: MockupModelProfile;
}>;

export type StoredMockupResult = Readonly<{
  hash: string;
  path: string;
  mimeType: "image/png";
  widthPixels: number;
  heightPixels: number;
  usage: Readonly<Record<string, number>>;
  elapsedMs: number;
}>;

export interface MockupGenerationWorkerDependencies {
  claimJob(jobId: string): Promise<MockupGenerationClaim | null>;
  loadBlob(path: string): Promise<Uint8Array>;
  storeBlob(path: string, bytes: Uint8Array): Promise<void>;
  completeJob(
    input: Readonly<{
      jobId: string;
      leaseToken: string;
      status: "SUCCEEDED" | "FAILED" | "MANUAL_REVIEW";
      day: StoredMockupResult | null;
      night: StoredMockupResult | null;
      errorCode: string | null;
      traceId: string;
    }>,
  ): Promise<void>;
  apiKey: string;
  fetcher?: typeof fetch;
}

const SHA = /^[a-f0-9]{64}$/;
const PATH = /^([1-9]\d{0,18})\/project-assets\/([a-f0-9]{64})$/;
const MAX_ASSET_BYTES = 12 * 1024 * 1024;
const WORKER_DEADLINE_MS = 270_000;
const PROVIDER_HEADROOM_MS = 20_000;

type PlacementBounds = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
}>;

export async function executeMockupGenerationJob(
  jobId: string,
  traceId: string,
  d: MockupGenerationWorkerDependencies,
): Promise<"SKIPPED" | "SUCCEEDED" | "FAILED"> {
  const runStage = async <T>(
    stage: string,
    action: () => Promise<T>,
    mode?: "DAY" | "NIGHT",
  ): Promise<T> => {
    const startedAt = Date.now();
    try {
      const value = await action();
      logMockupGenerationStage({
        traceId,
        jobId,
        stage,
        status: "ok",
        startedAt,
        mode,
      });
      return value;
    } catch (error) {
      logMockupGenerationStage({
        traceId,
        jobId,
        stage,
        status: "failed",
        startedAt,
        code: safeErrorCode(error),
        mode,
      });
      throw error;
    }
  };
  const claim = await runStage("claim", () => d.claimJob(jobId));
  if (!claim) return "SKIPPED";
  const workerStartedAt = Date.now();
  const deadlineAt = Date.now() + WORKER_DEADLINE_MS;
  let day: StoredMockupResult | null = null;
  let night: StoredMockupResult | null = null;
  try {
    if (
      claim.jobId !== jobId ||
      !d.apiKey ||
      !claim.dayPrompt ||
      (claim.nightPrompt !== null && !claim.nightPrompt) ||
      !validSource(claim.cleanPlate, claim.organizationId) ||
      !validSource(claim.artwork, claim.organizationId)
    ) {
      throw new Error("MOCKUP_CLAIM_INVALID");
    }
    const [cleanBytes, artworkBytes] = await runStage("blob_load", () =>
      Promise.all([
        d.loadBlob(claim.cleanPlate.path),
        d.loadBlob(claim.artwork.path),
      ]),
    );
    if (
      !validBytes(cleanBytes, claim.cleanPlate.hash) ||
      !validBytes(artworkBytes, claim.artwork.hash)
    ) {
      throw new Error("MOCKUP_ASSET_INVALID");
    }
    const { cleanPlate, artwork, placementReference, placementBounds } =
      await runStage("canonicalize", async () => {
        const cleanPlate = await canonicalImage(cleanBytes);
        const artwork = await canonicalImage(artworkBytes);
        const { image: placementReference, bounds: placementBounds } =
          await buildPlacementReference(cleanPlate, artwork, claim.placement);
        return { cleanPlate, artwork, placementReference, placementBounds };
      });
    const generate = async (
      mode: "DAY" | "NIGHT",
      prompt: string,
      currentRender?: MockupProviderImage,
    ): Promise<{
      stored: StoredMockupResult;
      image: MockupProviderImage;
    }> => {
      const startedAt = Date.now();
      const remainingMs = deadlineAt - startedAt - PROVIDER_HEADROOM_MS;
      if (remainingMs < 1_000) throw new Error("MOCKUP_WORKER_DEADLINE");
      const result = await runStage(
        "provider",
        () =>
          generateMockupImage({
            profile: {
              ...claim.profile,
              timeoutMs: Math.min(
                claim.profile.timeoutMs,
                claim.nightPrompt ? 120_000 : 180_000,
                remainingMs,
              ),
            },
            apiKey: d.apiKey,
            prompt,
            cleanPlate,
            artwork,
            placementReference,
            currentRender,
            fetcher: d.fetcher,
          }),
        mode,
      );
      const { output, dimensions } = await runStage(
        "qa",
        async () => {
          const providerOutput = await canonicalImage(result.bytes);
          const providerDimensions = await imageSize(providerOutput.bytes);
          const original = await imageSize(cleanPlate.bytes);
          const originalRatio = original.width / original.height;
          const edgeCropPixels = Math.max(
            providerDimensions.width -
              providerDimensions.height * originalRatio,
            providerDimensions.height -
              providerDimensions.width / originalRatio,
          );
          if (edgeCropPixels > 1) {
            throw new Error("MOCKUP_OUTPUT_ASPECT_INVALID");
          }
          const output =
            providerDimensions.width === original.width &&
            providerDimensions.height === original.height
              ? providerOutput
              : await canonicalImage(
                  new Uint8Array(
                    await sharp(providerOutput.bytes)
                      // A one-pixel edge crop preserves the model's geometry;
                      // stretching the two axes independently does not.
                      .resize(original.width, original.height, { fit: "cover" })
                      .png()
                      .toBuffer(),
                  ),
                );
          const dimensions = original;
          // DAY should preserve the clean plate's daylight appearance. NIGHT
          // may relight the full frame, but its scene structure stays fixed.
          if (
            mode === "DAY" &&
            !(await preservesUneditedScene(
              cleanPlate.bytes,
              output.bytes,
              placementBounds,
            ))
          ) {
            throw new Error("MOCKUP_SCENE_DRIFT");
          }
          if (
            !(await preservesEnvironmentStructure(
              cleanPlate.bytes,
              output.bytes,
              placementBounds,
            ))
          ) {
            throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
          }
          if (
            mode === "NIGHT" &&
            !(await hasNightEnvironment(
              cleanPlate.bytes,
              output.bytes,
              placementBounds,
            ))
          ) {
            throw new Error("MOCKUP_NIGHT_SCENE_UNCHANGED");
          }
          return { output, dimensions };
        },
        mode,
      );
      const hash = createHash("sha256").update(output.bytes).digest("hex");
      const path = `${claim.organizationId}/project-assets/${hash}`;
      await runStage("storage", () => d.storeBlob(path, output.bytes), mode);
      return {
        stored: {
          hash,
          path,
          mimeType: "image/png",
          widthPixels: dimensions.width,
          heightPixels: dimensions.height,
          usage: result.usage,
          elapsedMs: Date.now() - startedAt,
        },
        image: output,
      };
    };
    const dayResult = await generate("DAY", claim.dayPrompt);
    day = dayResult.stored;
    if (claim.nightPrompt) {
      // Use the accepted DAY render as a geometry reference so NIGHT retains
      // the same sign, placement and building while relighting the scene.
      const nightResult = await generate(
        "NIGHT",
        claim.nightPrompt,
        dayResult.image,
      );
      night = nightResult.stored;
    }
    await runStage("complete", () =>
      d.completeJob({
        jobId,
        leaseToken: claim.leaseToken,
        status: "SUCCEEDED",
        day,
        night,
        errorCode: null,
        traceId,
      }),
    );
    return "SUCCEEDED";
  } catch (error) {
    const errorCode = safeErrorCode(error);
    logMockupGenerationStage({
      traceId,
      jobId,
      stage: "job",
      status: "failed",
      startedAt: workerStartedAt,
      code: errorCode,
    });
    try {
      await runStage("complete", () =>
        d.completeJob({
          jobId,
          leaseToken: claim.leaseToken,
          status: "FAILED",
          day,
          night,
          errorCode,
          traceId,
        }),
      );
    } catch {
      // A lost DB response may follow a committed completion. Do not run the
      // paid model again; leave the claimed task for a read-only diagnosis.
      // The failed `complete` stage above contains the safe error code.
    }
    return "FAILED";
  }
}

function validSource(
  source: Readonly<{ path: string; hash: string; mimeType: string }>,
  organizationId: string,
): boolean {
  const match = PATH.exec(source.path);
  return Boolean(
    match &&
      match[1] === organizationId &&
      match[2] === source.hash &&
      SHA.test(source.hash) &&
      ["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(
        source.mimeType,
      ),
  );
}

function validBytes(bytes: Uint8Array, expectedHash: string): boolean {
  return (
    bytes.length > 0 &&
    bytes.length <= MAX_ASSET_BYTES &&
    createHash("sha256").update(bytes).digest("hex") === expectedHash
  );
}

async function canonicalImage(bytes: Uint8Array): Promise<MockupProviderImage> {
  const output = await sharp(bytes, {
    failOn: "error",
    limitInputPixels: 40_000_000,
    density: 144,
  })
    .rotate()
    .png()
    .toBuffer();
  if (output.length > MAX_ASSET_BYTES)
    throw new Error("MOCKUP_ASSET_TOO_LARGE");
  return { bytes: new Uint8Array(output), mimeType: "image/png" };
}

async function imageSize(
  bytes: Uint8Array,
): Promise<Readonly<{ width: number; height: number }>> {
  const meta = await sharp(bytes).metadata();
  if (!meta.width || !meta.height) throw new Error("MOCKUP_IMAGE_INVALID");
  return { width: meta.width, height: meta.height };
}

export async function makePlacementReference(
  cleanPlate: MockupProviderImage,
  artwork: MockupProviderImage,
  placement: MockupPromptPlacement,
): Promise<MockupProviderImage> {
  return (await buildPlacementReference(cleanPlate, artwork, placement)).image;
}

async function buildPlacementReference(
  cleanPlate: MockupProviderImage,
  artwork: MockupProviderImage,
  placement: MockupPromptPlacement,
): Promise<Readonly<{ image: MockupProviderImage; bounds: PlacementBounds }>> {
  const { width, height } = await imageSize(cleanPlate.bytes);
  if (
    !Number.isFinite(placement.centerX) ||
    !Number.isFinite(placement.centerY) ||
    !Number.isFinite(placement.widthRatio) ||
    !Number.isFinite(placement.rotationDegrees) ||
    placement.centerX < 0 ||
    placement.centerX > 1 ||
    placement.centerY < 0 ||
    placement.centerY > 1 ||
    placement.widthRatio <= 0 ||
    placement.widthRatio > 1 ||
    placement.rotationDegrees < -180 ||
    placement.rotationDegrees > 180
  ) {
    throw new Error("MOCKUP_PLACEMENT_INVALID");
  }
  const targetWidth = Math.max(1, Math.round(width * placement.widthRatio));
  const resized = await sharp(artwork.bytes)
    .resize({ width: targetWidth, withoutEnlargement: false })
    .rotate(placement.rotationDegrees, { background: "#00000000" })
    .png()
    .toBuffer();
  const artworkSize = await imageSize(resized);
  const left = Math.round(width * placement.centerX - artworkSize.width / 2);
  const top = Math.round(height * placement.centerY - artworkSize.height / 2);
  if (
    left < 0 ||
    top < 0 ||
    left + artworkSize.width > width ||
    top + artworkSize.height > height
  ) {
    throw new Error("MOCKUP_PLACEMENT_OUTSIDE_PHOTO");
  }
  const bytes = await sharp(cleanPlate.bytes)
    .composite([{ input: resized, left, top }])
    .png()
    .toBuffer();
  return {
    image: { bytes: new Uint8Array(bytes), mimeType: "image/png" },
    bounds: {
      left: left / width,
      top: top / height,
      right: (left + artworkSize.width) / width,
      bottom: (top + artworkSize.height) / height,
    },
  };
}

async function preservesUneditedScene(
  clean: Uint8Array,
  generated: Uint8Array,
  bounds: PlacementBounds,
): Promise<boolean> {
  const { data: original, info } = await sharp(clean)
    .resize(256, 256, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const edited = await sharp(generated)
    .resize(256, 256, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer();
  const left = bounds.left - Math.min(0.1, bounds.left / 2);
  const right = bounds.right + Math.min(0.1, (1 - bounds.right) / 2);
  const top = bounds.top - Math.min(0.1, bounds.top / 2);
  const bottom = bounds.bottom + Math.min(0.1, (1 - bounds.bottom) / 2);
  let sampled = 0;
  let drifted = 0;
  for (let y = 0; y < info.height; y += 4) {
    for (let x = 0; x < info.width; x += 4) {
      const nx = x / info.width;
      const ny = y / info.height;
      if (nx >= left && nx <= right && ny >= top && ny <= bottom) continue;
      const offset = (y * info.width + x) * 3;
      const delta =
        Math.abs(original[offset] - edited[offset]) +
        Math.abs(original[offset + 1] - edited[offset + 1]) +
        Math.abs(original[offset + 2] - edited[offset + 2]);
      sampled++;
      if (delta > 60) drifted++;
    }
  }
  return sampled > 0 && drifted / sampled < 0.2;
}

const STRUCTURE_EDGE_SIZE = 384;
const STRUCTURE_EDGE_THRESHOLD = 150;
const STRUCTURE_MATCH_RADIUS = 2;
const STRUCTURE_TILE_COUNT = 8;

async function preservesEnvironmentStructure(
  clean: Uint8Array,
  generated: Uint8Array,
  bounds: PlacementBounds,
): Promise<boolean> {
  const samples = sceneSamples(bounds);
  const [referenceGrayscale, candidateGrayscale] = await Promise.all([
    sceneGrayscale(clean),
    sceneGrayscale(generated),
  ]);
  const referenceBrightness = sceneBrightness(referenceGrayscale, samples);
  const candidateBrightness = sceneBrightness(candidateGrayscale, samples);
  const candidateThreshold = Math.max(
    24,
    STRUCTURE_EDGE_THRESHOLD *
      (candidateBrightness / Math.max(referenceBrightness, 1)),
  );
  const referenceEdges = sceneEdges(
    referenceGrayscale,
    STRUCTURE_EDGE_THRESHOLD,
  );
  const candidateEdges = sceneEdges(candidateGrayscale, candidateThreshold);
  const tileSize = STRUCTURE_EDGE_SIZE / STRUCTURE_TILE_COUNT;
  const referenceCounts = new Uint32Array(STRUCTURE_TILE_COUNT ** 2);
  const candidateCounts = new Uint32Array(STRUCTURE_TILE_COUNT ** 2);
  const referenceMatches = new Uint32Array(STRUCTURE_TILE_COUNT ** 2);
  const candidateMatches = new Uint32Array(STRUCTURE_TILE_COUNT ** 2);
  let referenceTotal = 0;
  let candidateTotal = 0;

  for (let y = 1; y < STRUCTURE_EDGE_SIZE - 1; y += 1) {
    for (let x = 1; x < STRUCTURE_EDGE_SIZE - 1; x += 1) {
      const offset = y * STRUCTURE_EDGE_SIZE + x;
      if (!samples[offset]) continue;
      const tile =
        Math.min(STRUCTURE_TILE_COUNT - 1, Math.floor(y / tileSize)) *
          STRUCTURE_TILE_COUNT +
        Math.min(STRUCTURE_TILE_COUNT - 1, Math.floor(x / tileSize));
      if (referenceEdges[offset]) {
        referenceCounts[tile] += 1;
        referenceTotal += 1;
        if (
          hasNearbyEdge(candidateEdges, samples, x, y, STRUCTURE_MATCH_RADIUS)
        ) {
          referenceMatches[tile] += 1;
        }
      }
      if (candidateEdges[offset]) {
        candidateCounts[tile] += 1;
        candidateTotal += 1;
        if (
          hasNearbyEdge(referenceEdges, samples, x, y, STRUCTURE_MATCH_RADIUS)
        ) {
          candidateMatches[tile] += 1;
        }
      }
    }
  }

  // Textureless images have no measurable geometry to compare. For images
  // with structure, require both global edge overlap and local coverage so a
  // small window/fixture cannot disappear inside an otherwise matching scene.
  if (referenceTotal < 12 && candidateTotal < 12) return true;
  if (referenceTotal < 12 || candidateTotal < 12) return false;
  if (
    sum(referenceMatches) / referenceTotal < 0.86 ||
    sum(candidateMatches) / candidateTotal < 0.86
  ) {
    return false;
  }

  for (let tile = 0; tile < referenceCounts.length; tile += 1) {
    const hasEnoughStructure =
      referenceCounts[tile] >= 8 || candidateCounts[tile] >= 8;
    if (!hasEnoughStructure) continue;
    if (
      (referenceCounts[tile] >= 8 &&
        referenceMatches[tile] / referenceCounts[tile] < 0.55) ||
      (candidateCounts[tile] >= 8 &&
        candidateMatches[tile] / candidateCounts[tile] < 0.55)
    ) {
      return false;
    }
  }
  return true;
}

function sceneEdges(grayscale: Buffer, edgeThreshold: number): Uint8Array {
  const edges = new Uint8Array(STRUCTURE_EDGE_SIZE ** 2);
  const width = STRUCTURE_EDGE_SIZE;
  for (let y = 1; y < width - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const topLeft = grayscale[(y - 1) * width + x - 1];
      const top = grayscale[(y - 1) * width + x];
      const topRight = grayscale[(y - 1) * width + x + 1];
      const left = grayscale[y * width + x - 1];
      const right = grayscale[y * width + x + 1];
      const bottomLeft = grayscale[(y + 1) * width + x - 1];
      const bottom = grayscale[(y + 1) * width + x];
      const bottomRight = grayscale[(y + 1) * width + x + 1];
      const horizontal =
        -topLeft + topRight - 2 * left + 2 * right - bottomLeft + bottomRight;
      const vertical =
        -topLeft - 2 * top - topRight + bottomLeft + 2 * bottom + bottomRight;
      if (Math.abs(horizontal) + Math.abs(vertical) >= edgeThreshold) {
        edges[y * width + x] = 1;
      }
    }
  }
  return edges;
}

async function sceneGrayscale(bytes: Uint8Array): Promise<Buffer> {
  return sharp(bytes)
    .resize(STRUCTURE_EDGE_SIZE, STRUCTURE_EDGE_SIZE, { fit: "fill" })
    .greyscale()
    .raw()
    .toBuffer();
}

function sceneBrightness(grayscale: Buffer, samples: Uint8Array): number {
  let total = 0;
  let count = 0;
  for (let offset = 0; offset < samples.length; offset += 1) {
    if (!samples[offset]) continue;
    total += grayscale[offset];
    count += 1;
  }
  return count ? total / count : 0;
}

function sceneSamples(bounds: PlacementBounds): Uint8Array {
  const padding = 0.025;
  const left = Math.max(0, bounds.left - padding);
  const right = Math.min(1, bounds.right + padding);
  const top = Math.max(0, bounds.top - padding);
  const bottom = Math.min(1, bounds.bottom + padding);
  const samples = new Uint8Array(STRUCTURE_EDGE_SIZE ** 2);
  for (let y = 0; y < STRUCTURE_EDGE_SIZE; y += 1) {
    for (let x = 0; x < STRUCTURE_EDGE_SIZE; x += 1) {
      const nx = x / STRUCTURE_EDGE_SIZE;
      const ny = y / STRUCTURE_EDGE_SIZE;
      if (nx < left || nx > right || ny < top || ny > bottom) {
        samples[y * STRUCTURE_EDGE_SIZE + x] = 1;
      }
    }
  }
  return samples;
}

function hasNearbyEdge(
  edges: Uint8Array,
  samples: Uint8Array,
  x: number,
  y: number,
  radius: number,
): boolean {
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const candidateX = x + dx;
      const candidateY = y + dy;
      const offset = candidateY * STRUCTURE_EDGE_SIZE + candidateX;
      if (samples[offset] && edges[offset]) return true;
    }
  }
  return false;
}

function sum(values: Uint32Array): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}

async function hasNightEnvironment(
  clean: Uint8Array,
  generated: Uint8Array,
  bounds: PlacementBounds,
): Promise<boolean> {
  const [original, night] = await Promise.all([
    sharp(clean)
      .resize(256, 256, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
    sharp(generated)
      .resize(256, 256, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer(),
  ]);
  const left = bounds.left - Math.min(0.1, bounds.left / 2);
  const right = bounds.right + Math.min(0.1, (1 - bounds.right) / 2);
  const top = bounds.top - Math.min(0.1, bounds.top / 2);
  const bottom = bounds.bottom + Math.min(0.1, (1 - bounds.bottom) / 2);
  let originalLight = 0;
  let nightLight = 0;
  let substantiallyDarker = 0;
  let sampled = 0;
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const nx = x / 256;
      const ny = y / 256;
      if (nx >= left && nx <= right && ny >= top && ny <= bottom) continue;
      const offset = (y * 256 + x) * 3;
      const source =
        (original[offset] + original[offset + 1] + original[offset + 2]) / 3;
      const result =
        (night[offset] + night[offset + 1] + night[offset + 2]) / 3;
      originalLight += source;
      nightLight += result;
      if (source - result > Math.max(12, source * 0.12)) substantiallyDarker++;
      sampled++;
    }
  }
  if (!sampled) return false;
  // An already dark clean plate needs no global day-to-night conversion.
  if (originalLight / sampled <= 100) return true;
  return (
    nightLight / originalLight < 0.82 && substantiallyDarker / sampled > 0.35
  );
}

function safeErrorCode(error: unknown): string {
  return error instanceof Error &&
    /^MOCKUP_[A-Z0-9_]{1,80}$/.test(error.message)
    ? error.message
    : "MOCKUP_GENERATION_FAILED";
}

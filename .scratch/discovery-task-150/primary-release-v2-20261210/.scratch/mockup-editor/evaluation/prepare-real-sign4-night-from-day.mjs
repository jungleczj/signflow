#!/usr/bin/env node
// Offline only. Freeze a real Project 11 NIGHT request that refines the already
// generated real DAY candidate while preserving the exact frozen site inputs.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";
import { buildMockupPrompt } from "../../../packages/vertical-signage/src/mockup-prompt.ts";

if (process.argv.length !== 2) throw new Error("No arguments; this script is offline only");
const here = path.dirname(fileURLToPath(import.meta.url));
const originalDir = path.join(here, "runs", "real-sign4-night");
const dayDir = path.join(here, "runs", "real-sign4-day");
const outputDir = path.join(here, "runs", "real-sign4-night-from-day");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const assert = (ok, code) => { if (!ok) throw new Error(code); };
const [sourceBytes, cleanPlate, artwork, reference, dayResultBytes, dayCandidate] = await Promise.all([
  readFile(path.join(originalDir, "source-manifest.json")),
  readFile(path.join(originalDir, "clean-plate.png")),
  readFile(path.join(originalDir, "artwork.png")),
  readFile(path.join(originalDir, "placement-reference.png")),
  readFile(path.join(dayDir, "paid-result.json")),
  readFile(path.join(dayDir, "candidate.jpg")),
]);
const source = JSON.parse(sourceBytes);
const day = JSON.parse(dayResultBytes);
assert(source.sourceStatus === "VERIFIED_REAL_PRODUCT_ASSET", "REAL_SOURCE_INVALID");
assert(source.projectId === "11" && source.signId === "38" && source.photoVersionId === "19" && source.activeCleanupVersionId === "8" && source.artwork?.id === "1", "SOURCE_SELECTION_CHANGED");
assert(source.composition?.nightView === true && source.paidCallMade === false && source.cloudWriteMade === false, "SOURCE_STATUS_INVALID");
assert(sha(cleanPlate) === source.cleanPlate.hash && sha(artwork) === source.artwork.hash && sha(reference) === source.placementReferenceSha256, "FROZEN_SOURCE_BYTES_CHANGED");
assert(day.kind === "TASK22_REAL_SIGN4_FOLLOWUP_EVALUATION" && day.candidateCase === "day" && day.projectId === source.projectId && day.signId === source.signId && day.photoVersionId === source.photoVersionId && day.cleanupVersionId === source.activeCleanupVersionId && day.artworkVersionId === source.artwork.id, "DAY_CANDIDATE_PROVENANCE_INVALID");
assert(day.result === "CANDIDATE_SAVED_UNREVIEWED" && day.paidCallMade === true && day.httpStatus === 200 && day.output?.filename === "candidate.jpg" && day.output?.mimeType === "image/jpeg", "DAY_CANDIDATE_STATUS_INVALID");
assert(day.requestBodySha256 === "0636f6e16fe1589d49cc7986cba3c10b736c25149ced90bf3ebd694dcd2cd791", "FROZEN_DAY_REQUEST_CHANGED");
assert(sha(dayCandidate) === day.output.sha256, "DAY_CANDIDATE_HASH_MISMATCH");
const dayMeta = await sharp(dayCandidate).metadata();
assert(dayMeta.width === day.output.width && dayMeta.height === day.output.height, "DAY_CANDIDATE_DIMENSIONS_CHANGED");
const refinement = "Use CURRENT_RENDER as the authoritative completed DAY design. Keep its exact sign contours, icon, glyph shapes, spacing, physical depth, mounting points, position and scale; do not redesign, reletter or move any part. Convert the whole scene in CURRENT_RENDER to believable NIGHT: replace daytime sky and daytime reflections visible through glass with night sky/ambient night reflections, and give facade, glazing, plants, pavement and visible ground coherent night exposure. Remove daylight-bright patches, especially reflected daylight and sunlit ground, while retaining all building details and scene geometry. Illuminate the sign only according to the selected LED color and lighting construction, with physically local spill. Preserve the daytime version separately; output one full-frame NIGHT image.";
const prompt = buildMockupPrompt(source.spec, source.placement, "NIGHT", refinement).text;
assert(prompt.includes("CURRENT_RENDER") && prompt.includes("Convert the whole scene"), "NIGHT_FROM_DAY_PROMPT_INVALID");
const imagePart = (bytes, mimeType) => ({ inlineData: { mimeType, data: bytes.toString("base64") } });
const requestBody = JSON.stringify({ contents: [{ role: "user", parts: [
  { text: prompt },
  { text: "CLEAN_PLATE image:" }, imagePart(cleanPlate, "image/png"),
  { text: "ARTWORK image:" }, imagePart(artwork, "image/png"),
  { text: "PLACEMENT_REFERENCE image:" }, imagePart(reference, "image/png"),
  { text: "CURRENT_RENDER image:" }, imagePart(dayCandidate, "image/jpeg"),
] }], generationConfig: { responseModalities: ["IMAGE"] } });
const manifest = {
  kind: "TASK22_REAL_SIGN4_NIGHT_FROM_DAY_INPUT",
  source: "authenticated Project 11 saved Cleanup + uploaded artwork + real DAY candidate",
  sourceStatus: "VERIFIED_REAL_PRODUCT_ASSET_WITH_UNREVIEWED_DAY_CANDIDATE",
  sourceInputManifestSha256: sha(sourceBytes),
  dayPaidResultSha256: sha(dayResultBytes),
  projectId: source.projectId,
  signId: source.signId,
  photoVersionId: source.photoVersionId,
  cleanupVersionId: source.activeCleanupVersionId,
  artworkVersionId: source.artwork.id,
  composition: source.composition,
  spec: source.spec,
  placement: source.placement,
  mode: "NIGHT",
  cleanPlateSha256: sha(cleanPlate),
  artworkSha256: sha(artwork),
  placementReferenceSha256: sha(reference),
  currentRenderSha256: sha(dayCandidate),
  promptSha256: sha(prompt),
  requestBodySha256: sha(requestBody),
  paidCallMade: false,
  cloudWriteMade: false,
  caveat: "DAY candidate is a model output marked CANDIDATE_SAVED_UNREVIEWED, not an accepted product version.",
};
await mkdir(outputDir, { mode: 0o700 });
for (const [name, bytes] of [
  ["clean-plate.png", cleanPlate],
  ["artwork.png", artwork],
  ["placement-reference.png", reference],
  ["current-render.jpg", dayCandidate],
  ["prompt.txt", prompt],
  ["request.json", requestBody],
  ["source-manifest.json", `${JSON.stringify(manifest, null, 2)}\n`],
]) {
  await writeFile(path.join(outputDir, name), bytes, { flag: "wx", mode: 0o600 });
}
console.log(JSON.stringify({ outputDir, requestBodySha256: manifest.requestBodySha256, currentRenderSha256: manifest.currentRenderSha256, paidCallMade: false, cloudWriteMade: false }));

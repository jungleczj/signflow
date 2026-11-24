#!/usr/bin/env node
// Frozen real-photo NIGHT-from-DAY candidate. --check is read-only/offline.
// --send creates one permanent exclusive attempt marker before any paid fetch.
import { createHash } from "node:crypto";
import { access, open, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const inputDir = path.join(here, "runs", "real-sign4-night-from-day");
const action = process.argv[2];
if (process.argv.length !== 3 || !["--check", "--send"].includes(action)) {
  throw new Error("Use --check or --send");
}
const send = action === "--send";
if (send && process.env.MOCKUP_REAL_PAID_CALL !== "I_CONFIRM_ONE_REAL_SIGN4_NIGHT_FROM_DAY_CANDIDATE") {
  throw new Error("--send needs MOCKUP_REAL_PAID_CALL=I_CONFIRM_ONE_REAL_SIGN4_NIGHT_FROM_DAY_CANDIDATE");
}
if (send && !process.env.GEMINI_API_KEY) throw new Error("--send needs GEMINI_API_KEY in the process environment");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const assert = (ok, code) => { if (!ok) throw new Error(code); };
const [manifestBytes, requestBytes, clean, artwork, reference, currentRender, promptBytes, routeBytes, sourceBytes, dayResultBytes] = await Promise.all([
  readFile(path.join(inputDir, "source-manifest.json")),
  readFile(path.join(inputDir, "request.json")),
  readFile(path.join(inputDir, "clean-plate.png")),
  readFile(path.join(inputDir, "artwork.png")),
  readFile(path.join(inputDir, "placement-reference.png")),
  readFile(path.join(inputDir, "current-render.jpg")),
  readFile(path.join(inputDir, "prompt.txt")),
  readFile(path.join(here, "model-route.snapshot.json")),
  readFile(path.join(here, "runs", "real-sign4-night", "source-manifest.json")),
  readFile(path.join(here, "runs", "real-sign4-day", "paid-result.json")),
]);
const manifest = JSON.parse(manifestBytes);
const route = JSON.parse(routeBytes);
const day = JSON.parse(dayResultBytes);
const request = JSON.parse(requestBytes);
const frozenHash = "829958d25063e74bfd07e9b6deaa59794aa22a54d2d0b354f06d55bb3c7fe4c1";
assert(manifest.kind === "TASK22_REAL_SIGN4_NIGHT_FROM_DAY_INPUT" && manifest.sourceStatus === "VERIFIED_REAL_PRODUCT_ASSET_WITH_UNREVIEWED_DAY_CANDIDATE", "INPUT_PROVENANCE_INVALID");
assert(manifest.projectId === "11" && manifest.signId === "38" && manifest.photoVersionId === "19" && manifest.cleanupVersionId === "8" && manifest.artworkVersionId === "1", "INPUT_SELECTION_CHANGED");
assert(manifest.mode === "NIGHT" && manifest.composition?.nightView === true && manifest.paidCallMade === false && manifest.cloudWriteMade === false, "INPUT_STATUS_INVALID");
assert(sha(sourceBytes) === manifest.sourceInputManifestSha256 && sha(dayResultBytes) === manifest.dayPaidResultSha256, "PARENT_MANIFEST_CHANGED");
assert(day.result === "CANDIDATE_SAVED_UNREVIEWED" && day.paidCallMade === true && day.httpStatus === 200 && day.output?.sha256 === manifest.currentRenderSha256, "DAY_CANDIDATE_CHANGED");
assert(sha(clean) === manifest.cleanPlateSha256 && sha(artwork) === manifest.artworkSha256 && sha(reference) === manifest.placementReferenceSha256 && sha(currentRender) === manifest.currentRenderSha256, "INPUT_ASSET_HASH_MISMATCH");
assert(manifest.cleanPlateSha256 === "e5c654c4067fd85bfe52d756c956753a864dd6d1e74c57ab491cd75fd053735c" && manifest.artworkSha256 === "6209c86115d1182e03d9a9be6bb114547885c9213dedcd232b7843f399c8b737", "FROZEN_PRODUCT_ASSET_CHANGED");
assert(sha(promptBytes) === manifest.promptSha256 && sha(requestBytes) === frozenHash && manifest.requestBodySha256 === frozenHash, "FROZEN_REQUEST_CHANGED");
const parts = request?.contents?.[0]?.parts;
assert(request.contents?.length === 1 && request.contents[0].role === "user" && parts?.length === 9, "REQUEST_SHAPE_INVALID");
assert(request.generationConfig?.responseModalities?.length === 1 && request.generationConfig.responseModalities[0] === "IMAGE", "RESPONSE_MODE_INVALID");
assert(parts[0].text === promptBytes.toString("utf8") && parts[0].text.includes("Convert the whole scene in CURRENT_RENDER to believable NIGHT"), "NIGHT_FROM_DAY_PROMPT_CHANGED");
for (const [labelIndex, imageIndex, label, mimeType, bytes] of [
  [1, 2, "CLEAN_PLATE image:", "image/png", clean],
  [3, 4, "ARTWORK image:", "image/png", artwork],
  [5, 6, "PLACEMENT_REFERENCE image:", "image/png", reference],
  [7, 8, "CURRENT_RENDER image:", "image/jpeg", currentRender],
]) {
  assert(parts[labelIndex]?.text === label && parts[imageIndex]?.inlineData?.mimeType === mimeType, "REQUEST_PART_LABEL_INVALID");
  assert(Buffer.from(parts[imageIndex].inlineData.data, "base64").equals(bytes), "REQUEST_PART_BYTES_CHANGED");
}
assert(route.routeKey === "image.mockup.generate" && route.provider === "GOOGLE" && route.purpose === "SIGN_MOCKUP" && route.modelId === "gemini-nano-banana-2.1" && route.status === "PENDING_EVALUATION" && route.evaluated === false, "ROUTE_SNAPSHOT_CHANGED");
const endpoint = new URL(route.endpoint);
assert(endpoint.protocol === "https:" && endpoint.hostname === "generativelanguage.googleapis.com" && endpoint.pathname === `/v1beta/models/${route.modelId}:generateContent` && !endpoint.search && !endpoint.hash && !endpoint.username && !endpoint.password && !endpoint.port, "PROVIDER_ENDPOINT_INVALID");
const markerPath = path.join(inputDir, "paid-attempt.json");
const resultPath = path.join(inputDir, "paid-result.json");
const result = {
  kind: "TASK22_REAL_SIGN4_NIGHT_FROM_DAY_EVALUATION",
  projectId: manifest.projectId,
  signId: manifest.signId,
  photoVersionId: manifest.photoVersionId,
  cleanupVersionId: manifest.cleanupVersionId,
  artworkVersionId: manifest.artworkVersionId,
  currentRenderSha256: manifest.currentRenderSha256,
  modelId: route.modelId,
  mode: "NIGHT",
  requestBodySha256: frozenHash,
  paidCallMade: false,
  cloudWriteMade: false,
};
if (!send) {
  let markerExists = false;
  try { await access(markerPath); markerExists = true; }
  catch (error) { if (error?.code !== "ENOENT") throw error; }
  console.log(JSON.stringify({ ...result, check: "PASS", readyForPaidCall: !markerExists, candidateDir: inputDir }));
  process.exit(0);
}
const marker = await open(markerPath, "wx", 0o600);
try { await marker.writeFile(`${JSON.stringify({ requestBodySha256: frozenHash, startedAtUtc: new Date().toISOString() })}\n`); }
finally { await marker.close(); }
result.paidCallMade = true;
result.startedAtUtc = new Date().toISOString();
const startedAt = Date.now();
try {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
    body: requestBytes,
    signal: AbortSignal.timeout(180_000),
    redirect: "error",
    cache: "no-store",
  });
  result.httpStatus = response.status;
  result.elapsedMs = Date.now() - startedAt;
  assert(response.ok, `PROVIDER_HTTP_${response.status}`);
  const payload = await response.json();
  const images = payload.candidates?.[0]?.content?.parts?.filter((part) => part.inlineData);
  assert(payload.candidates?.length === 1 && images?.length === 1, "PROVIDER_IMAGE_SHAPE_INVALID");
  const { mimeType, data } = images[0].inlineData;
  assert(["image/png", "image/jpeg", "image/webp"].includes(mimeType) && typeof data === "string", "PROVIDER_IMAGE_MIME_INVALID");
  const bytes = Buffer.from(data, "base64");
  assert(bytes.length > 0 && bytes.length <= 16 * 1024 * 1024, "PROVIDER_IMAGE_SIZE_INVALID");
  const imageMeta = await sharp(bytes).metadata();
  assert(imageMeta.width && imageMeta.height, "PROVIDER_IMAGE_DECODE_FAILED");
  const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[mimeType];
  const filename = `candidate.${ext}`;
  await writeFile(path.join(inputDir, filename), bytes, { flag: "wx", mode: 0o600 });
  result.result = "CANDIDATE_SAVED_UNREVIEWED";
  result.output = { filename, mimeType, width: imageMeta.width, height: imageMeta.height, sha256: sha(bytes) };
  result.usage = Object.fromEntries(["promptTokenCount", "candidatesTokenCount", "totalTokenCount"]
    .filter((key) => Number.isSafeInteger(payload.usageMetadata?.[key]))
    .map((key) => [key, payload.usageMetadata[key]]));
} catch (error) {
  result.elapsedMs ??= Date.now() - startedAt;
  result.result = "REQUEST_FAILED_OR_UNCONFIRMED";
  result.errorCode = error instanceof Error && /^PROVIDER_[A-Z0-9_]+$/.test(error.message)
    ? error.message : "PROVIDER_REQUEST_UNCONFIRMED";
  await writeFile(resultPath, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  console.error(JSON.stringify({ result: result.result, errorCode: result.errorCode, paidCallMade: true }));
  process.exitCode = 1;
}
if (result.result === "CANDIDATE_SAVED_UNREVIEWED") {
  await writeFile(resultPath, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify({ result: result.result, output: result.output, usage: result.usage, elapsedMs: result.elapsedMs, paidCallMade: true }));
}

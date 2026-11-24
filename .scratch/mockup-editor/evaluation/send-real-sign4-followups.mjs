#!/usr/bin/env node
// One frozen real-photo NIGHT v2 or DAY evaluation request.
// --send may incur a Gemini charge, and its exclusive marker is never removed.
import { createHash } from "node:crypto";
import { access, open, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const caseName = args[0] === "--case" ? args[1] : undefined;
const action = args[2];
const cases = {
  "night-v2": {
    mode: "NIGHT",
    requestHash:
      "78ebd7ff4ab36c8aeb973f585bc7d3a4225776203d23b2de54435aebfb9fab8d",
    confirmation: "I_CONFIRM_ONE_REAL_SIGN4_NIGHT_V2_CANDIDATE",
  },
  day: {
    mode: "DAY",
    requestHash:
      "0636f6e16fe1589d49cc7986cba3c10b736c25149ced90bf3ebd694dcd2cd791",
    confirmation: "I_CONFIRM_ONE_REAL_SIGN4_DAY_CANDIDATE",
  },
};
if (
  args.length !== 3 ||
  !Object.hasOwn(cases, caseName) ||
  !["--check", "--send"].includes(action)
) {
  throw new Error("Use --case night-v2|day --check|--send");
}
const selected = cases[caseName];
const inputDir = path.join(here, "runs", `real-sign4-${caseName}`);
const send = action === "--send";
if (send && process.env.MOCKUP_REAL_PAID_CALL !== selected.confirmation) {
  throw new Error(
    `--send needs MOCKUP_REAL_PAID_CALL=${selected.confirmation}`,
  );
}
if (send && !process.env.GEMINI_API_KEY) {
  throw new Error("--send needs GEMINI_API_KEY in the process environment");
}

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
function assert(condition, code) {
  if (!condition) throw new Error(code);
}
const [
  manifestBytes,
  requestBytes,
  cleanPlate,
  artwork,
  reference,
  promptBytes,
  routeBytes,
] = await Promise.all([
  readFile(path.join(inputDir, "source-manifest.json")),
  readFile(path.join(inputDir, "request.json")),
  readFile(path.join(inputDir, "clean-plate.png")),
  readFile(path.join(inputDir, "artwork.png")),
  readFile(path.join(inputDir, "placement-reference.png")),
  readFile(path.join(inputDir, "prompt.txt")),
  readFile(path.join(here, "model-route.snapshot.json")),
]);
const source = JSON.parse(manifestBytes);
const originalManifestBytes = await readFile(
  path.join(here, "runs", "real-sign4-night", "source-manifest.json"),
);
const route = JSON.parse(routeBytes);
const request = JSON.parse(requestBytes);
const frozenRequestHash = selected.requestHash;
assert(
  source.sourceStatus === "VERIFIED_REAL_PRODUCT_ASSET",
  "SOURCE_PROVENANCE_INVALID",
);
assert(
  source.derivedFromManifestSha256 === sha(originalManifestBytes),
  "ORIGINAL_REAL_ASSET_MANIFEST_CHANGED",
);
assert(
  source.projectId === "11" &&
    source.signId === "38" &&
    source.photoVersionId === "19",
  "PHOTO_SELECTION_CHANGED",
);
assert(
  source.activeCleanupVersionId === "8" && source.artwork?.id === "1",
  "SAVED_ASSET_SELECTION_CHANGED",
);
assert(
  source.mode === selected.mode &&
    source.candidateCase === caseName &&
    source.composition?.nightView === true &&
    source.derivedFrom === "real-sign4-night",
  "CANDIDATE_CASE_CHANGED",
);
assert(
  source.paidCallMade === false && source.cloudWriteMade === false,
  "SOURCE_SIDE_EFFECT_STATUS_INVALID",
);
assert(sha(cleanPlate) === source.cleanPlate.hash, "CLEAN_PLATE_HASH_MISMATCH");
assert(sha(artwork) === source.artwork.hash, "ARTWORK_HASH_MISMATCH");
assert(
  sha(reference) === source.placementReferenceSha256,
  "PLACEMENT_REFERENCE_HASH_MISMATCH",
);
assert(sha(promptBytes) === source.promptSha256, "PROMPT_HASH_MISMATCH");
assert(
  sha(requestBytes) === frozenRequestHash &&
    source.requestBodySha256 === frozenRequestHash,
  "FROZEN_REQUEST_CHANGED",
);
assert(
  source.cleanPlate.hash ===
    "e5c654c4067fd85bfe52d756c956753a864dd6d1e74c57ab491cd75fd053735c",
  "FROZEN_CLEAN_PLATE_CHANGED",
);
assert(
  source.artwork.hash ===
    "6209c86115d1182e03d9a9be6bb114547885c9213dedcd232b7843f399c8b737",
  "FROZEN_ARTWORK_CHANGED",
);
const parts = request?.contents?.[0]?.parts;
assert(
  request?.contents?.length === 1 &&
    request.contents[0].role === "user" &&
    parts?.length === 7,
  "REQUEST_SHAPE_INVALID",
);
assert(
  request.generationConfig?.responseModalities?.length === 1 &&
    request.generationConfig.responseModalities[0] === "IMAGE",
  "RESPONSE_MODE_INVALID",
);
assert(
  parts[0].text === promptBytes.toString("utf8"),
  "REQUEST_PROMPT_CHANGED",
);
assert(
  parts[1].text === "CLEAN_PLATE image:" &&
    parts[3].text === "ARTWORK image:" &&
    parts[5].text === "PLACEMENT_REFERENCE image:",
  "IMAGE_LABELS_INVALID",
);
for (const [partIndex, bytes] of [
  [2, cleanPlate],
  [4, artwork],
  [6, reference],
]) {
  assert(
    parts[partIndex]?.inlineData?.mimeType === "image/png",
    "IMAGE_MIME_INVALID",
  );
  assert(
    Buffer.from(parts[partIndex].inlineData.data, "base64").equals(bytes),
    "REQUEST_IMAGE_BYTES_CHANGED",
  );
}
if (selected.mode === "NIGHT") {
  assert(
    parts[0].text.includes(
      "Replace daylight sky and sunlight reflections in glass",
    ) &&
      parts[0].text.includes(
        "darken visible ground, pavement and other distant surfaces",
      ),
    "WHOLE_SCENE_NIGHT_V2_RULE_MISSING",
  );
} else {
  assert(
    parts[0].text.includes(
      "Preserve the original daylight scene exposure and colors",
    ),
    "DAY_PRESERVATION_RULE_MISSING",
  );
}
assert(
  route.routeKey === "image.mockup.generate" &&
    route.provider === "GOOGLE" &&
    route.purpose === "SIGN_MOCKUP",
  "ROUTE_IDENTITY_INVALID",
);
assert(
  route.modelId === "gemini-nano-banana-2.1" &&
    route.status === "PENDING_EVALUATION" &&
    route.evaluated === false,
  "ROUTE_CANDIDATE_CHANGED",
);
const endpoint = new URL(route.endpoint);
assert(
  endpoint.protocol === "https:" &&
    endpoint.hostname === "generativelanguage.googleapis.com" &&
    endpoint.pathname === `/v1beta/models/${route.modelId}:generateContent`,
  "PROVIDER_ENDPOINT_INVALID",
);
assert(
  !endpoint.search &&
    !endpoint.hash &&
    !endpoint.username &&
    !endpoint.password &&
    !endpoint.port,
  "PROVIDER_ENDPOINT_EXTRA_FIELDS",
);
const inputMeta = await sharp(cleanPlate).metadata();
assert(
  inputMeta.width === source.cleanPlate.width &&
    inputMeta.height === source.cleanPlate.height,
  "CLEAN_PLATE_DIMENSIONS_CHANGED",
);
const resultPath = path.join(inputDir, "paid-result.json");
const markerPath = path.join(inputDir, "paid-attempt.json");
const summary = {
  kind: "TASK22_REAL_SIGN4_FOLLOWUP_EVALUATION",
  candidateCase: caseName,
  projectId: source.projectId,
  signId: source.signId,
  photoVersionId: source.photoVersionId,
  cleanupVersionId: source.activeCleanupVersionId,
  artworkVersionId: source.artwork.id,
  modelId: route.modelId,
  mode: source.mode,
  requestBodySha256: frozenRequestHash,
  paidCallMade: false,
  cloudWriteMade: false,
};
if (!send) {
  let attemptExists = false;
  try {
    await access(markerPath);
    attemptExists = true;
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  console.log(
    JSON.stringify({
      ...summary,
      check: "PASS",
      readyForPaidCall: !attemptExists,
      candidateDir: inputDir,
    }),
  );
  process.exit(0);
}

// Reserve the attempt before fetch. A timeout or lost response may still be billed.
const marker = await open(markerPath, "wx", 0o600);
try {
  await marker.writeFile(
    `${JSON.stringify({ requestBodySha256: frozenRequestHash, startedAtUtc: new Date().toISOString() })}\n`,
  );
} finally {
  await marker.close();
}
summary.paidCallMade = true;
summary.startedAtUtc = new Date().toISOString();
const startedAt = Date.now();
try {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": process.env.GEMINI_API_KEY,
    },
    body: requestBytes,
    signal: AbortSignal.timeout(180_000),
    redirect: "error",
    cache: "no-store",
  });
  summary.httpStatus = response.status;
  summary.elapsedMs = Date.now() - startedAt;
  assert(response.ok, `PROVIDER_HTTP_${response.status}`);
  const payload = await response.json();
  const imageParts = payload.candidates?.[0]?.content?.parts?.filter(
    (part) => part.inlineData,
  );
  assert(
    payload.candidates?.length === 1 && imageParts?.length === 1,
    "PROVIDER_IMAGE_SHAPE_INVALID",
  );
  const { mimeType, data } = imageParts[0].inlineData;
  assert(
    ["image/png", "image/jpeg", "image/webp"].includes(mimeType) &&
      typeof data === "string",
    "PROVIDER_IMAGE_MIME_INVALID",
  );
  const imageBytes = Buffer.from(data, "base64");
  assert(
    imageBytes.length > 0 && imageBytes.length <= 16 * 1024 * 1024,
    "PROVIDER_IMAGE_SIZE_INVALID",
  );
  const outputMeta = await sharp(imageBytes).metadata();
  assert(outputMeta.width && outputMeta.height, "PROVIDER_IMAGE_DECODE_FAILED");
  const ext = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[
    mimeType
  ];
  const filename = `candidate.${ext}`;
  await writeFile(path.join(inputDir, filename), imageBytes, { mode: 0o600 });
  summary.result = "CANDIDATE_SAVED_UNREVIEWED";
  summary.output = {
    filename,
    mimeType,
    width: outputMeta.width,
    height: outputMeta.height,
    sha256: sha(imageBytes),
  };
  summary.usage = Object.fromEntries(
    ["promptTokenCount", "candidatesTokenCount", "totalTokenCount"]
      .filter((key) => Number.isSafeInteger(payload.usageMetadata?.[key]))
      .map((key) => [key, payload.usageMetadata[key]]),
  );
} catch (error) {
  summary.elapsedMs ??= Date.now() - startedAt;
  summary.result = "REQUEST_FAILED_OR_UNCONFIRMED";
  summary.errorCode =
    error instanceof Error && /^PROVIDER_[A-Z0-9_]+$/.test(error.message)
      ? error.message
      : "PROVIDER_REQUEST_UNCONFIRMED";
  await writeFile(resultPath, `${JSON.stringify(summary, null, 2)}\n`, {
    mode: 0o600,
  });
  console.error(
    JSON.stringify({
      result: summary.result,
      errorCode: summary.errorCode,
      paidCallMade: true,
    }),
  );
  process.exitCode = 1;
}
if (summary.result === "CANDIDATE_SAVED_UNREVIEWED") {
  await writeFile(resultPath, `${JSON.stringify(summary, null, 2)}\n`, {
    mode: 0o600,
  });
  console.log(
    JSON.stringify({
      result: summary.result,
      output: summary.output,
      usage: summary.usage,
      elapsedMs: summary.elapsedMs,
      paidCallMade: true,
    }),
  );
}

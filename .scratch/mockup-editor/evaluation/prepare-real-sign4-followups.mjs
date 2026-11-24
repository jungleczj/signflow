#!/usr/bin/env node
// Offline only: derive NIGHT v2 or DAY from the same frozen real Sign 4 assets.
// Never edits the original real-sign4-night evidence and never calls Gemini.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";
import { buildMockupPrompt } from "../../../packages/vertical-signage/src/mockup-prompt.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const caseName = args[0] === "--case" ? args[1] : undefined;
if (args.length !== 2 || !["night-v2", "day"].includes(caseName)) {
  throw new Error("Use --case night-v2|day");
}
const mode = caseName === "night-v2" ? "NIGHT" : "DAY";
const originalDir = path.join(here, "runs", "real-sign4-night");
const outputDir = path.join(here, "runs", `real-sign4-${caseName}`);
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const assert = (ok, code) => {
  if (!ok) throw new Error(code);
};
const [sourceBytes, cleanPlate, artwork, reference] = await Promise.all([
  readFile(path.join(originalDir, "source-manifest.json")),
  readFile(path.join(originalDir, "clean-plate.png")),
  readFile(path.join(originalDir, "artwork.png")),
  readFile(path.join(originalDir, "placement-reference.png")),
]);
const source = JSON.parse(sourceBytes);
assert(
  source.sourceStatus === "VERIFIED_REAL_PRODUCT_ASSET",
  "SOURCE_PROVENANCE_INVALID",
);
assert(
  source.projectId === "11" &&
    source.signId === "38" &&
    source.photoVersionId === "19" &&
    source.activeCleanupVersionId === "8",
  "PHOTO_SELECTION_CHANGED",
);
assert(
  source.artwork?.id === "1" && source.composition?.nightView === true,
  "ARTWORK_OR_COMPOSITION_CHANGED",
);
assert(
  source.paidCallMade === false && source.cloudWriteMade === false,
  "SOURCE_MANIFEST_SIDE_EFFECT_INVALID",
);
assert(
  sha(cleanPlate) === source.cleanPlate.hash &&
    sha(artwork) === source.artwork.hash &&
    sha(reference) === source.placementReferenceSha256,
  "SOURCE_ASSET_HASH_MISMATCH",
);
assert(
  source.cleanPlate.hash ===
    "e5c654c4067fd85bfe52d756c956753a864dd6d1e74c57ab491cd75fd053735c",
  "CLEAN_PLATE_NOT_FROZEN",
);
assert(
  source.artwork.hash ===
    "6209c86115d1182e03d9a9be6bb114547885c9213dedcd232b7843f399c8b737",
  "ARTWORK_NOT_FROZEN",
);
const meta = await sharp(cleanPlate).metadata();
assert(
  meta.width === source.cleanPlate.width &&
    meta.height === source.cleanPlate.height,
  "SOURCE_IMAGE_DIMENSIONS_CHANGED",
);
const prompt = buildMockupPrompt(source.spec, source.placement, mode).text;
if (mode === "NIGHT") {
  assert(
    prompt.includes("Replace daylight sky and sunlight reflections in glass"),
    "NIGHT_V2_RULE_MISSING",
  );
  assert(
    prompt.includes(
      "darken visible ground, pavement and other distant surfaces",
    ),
    "GROUND_EXPOSURE_RULE_MISSING",
  );
} else {
  assert(
    prompt.includes("Preserve the original daylight scene exposure and colors"),
    "DAY_RULE_MISSING",
  );
}
const imagePart = (bytes) => ({
  inlineData: { mimeType: "image/png", data: bytes.toString("base64") },
});
const requestBody = JSON.stringify({
  contents: [
    {
      role: "user",
      parts: [
        { text: prompt },
        { text: "CLEAN_PLATE image:" },
        imagePart(cleanPlate),
        { text: "ARTWORK image:" },
        imagePart(artwork),
        { text: "PLACEMENT_REFERENCE image:" },
        imagePart(reference),
      ],
    },
  ],
  generationConfig: { responseModalities: ["IMAGE"] },
});
const next = {
  ...source,
  candidateCase: caseName,
  derivedFrom: "real-sign4-night",
  derivedFromManifestSha256: sha(sourceBytes),
  mode,
  cleanPlate: {
    ...source.cleanPlate,
    path: path.join(outputDir, "clean-plate.png"),
  },
  artwork: { ...source.artwork, path: path.join(outputDir, "artwork.png") },
  promptSha256: sha(prompt),
  requestBodySha256: sha(requestBody),
  requestPath: path.join(outputDir, "request.json"),
  paidCallMade: false,
  cloudWriteMade: false,
};
assert(
  next.requestBodySha256 !== source.requestBodySha256,
  "FOLLOWUP_REQUEST_MATCHES_V1",
);
await mkdir(outputDir, { mode: 0o700 });
const files = [
  ["clean-plate.png", cleanPlate],
  ["artwork.png", artwork],
  ["placement-reference.png", reference],
  ["prompt.txt", prompt],
  ["request.json", requestBody],
  ["source-manifest.json", `${JSON.stringify(next, null, 2)}\n`],
];
for (const [name, bytes] of files) {
  await writeFile(path.join(outputDir, name), bytes, {
    flag: "wx",
    mode: 0o600,
  });
}
console.log(
  JSON.stringify({
    caseName,
    outputDir,
    mode,
    requestBodySha256: next.requestBodySha256,
    cleanPlateSha256: next.cleanPlate.hash,
    artworkSha256: next.artwork.hash,
    paidCallMade: false,
  }),
);

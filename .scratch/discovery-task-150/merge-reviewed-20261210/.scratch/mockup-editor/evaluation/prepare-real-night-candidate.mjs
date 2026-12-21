#!/usr/bin/env node
// Task 22 evaluation only: freeze the actual selected Project 11 Sign 5 inputs.
// Default/--prepare is offline. --send makes exactly one paid Gemini request.
import { createHash } from "node:crypto";
import { access, mkdir, open, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";
import { buildMockupPrompt } from "../../../packages/vertical-signage/src/mockup-prompt.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const sourceIndex = args.indexOf("--input-dir");
const sourceDir = sourceIndex >= 0 ? args[sourceIndex + 1] : undefined;
const send = args.includes("--send");
const allowed = ["--input-dir", sourceDir, "--prepare", "--send"];
if (
  !sourceDir ||
  !path.isAbsolute(sourceDir) ||
  args.some((arg) => !allowed.includes(arg)) ||
  (send && args.includes("--prepare"))
) {
  throw new Error(
    "Use --input-dir /absolute/path/to/real-project11-sign5-run [--prepare|--send]",
  );
}
if (
  send &&
  process.env.MOCKUP_REAL_PAID_CALL !== "I_CONFIRM_ONE_REAL_NIGHT_CANDIDATE"
) {
  throw new Error(
    "--send needs MOCKUP_REAL_PAID_CALL=I_CONFIRM_ONE_REAL_NIGHT_CANDIDATE",
  );
}
if (send && !process.env.GEMINI_API_KEY) {
  throw new Error("--send needs GEMINI_API_KEY in the process environment");
}

function sha(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}
function imagePart(bytes) {
  return {
    inlineData: { mimeType: "image/png", data: bytes.toString("base64") },
  };
}
function validColor(source, srgb) {
  if (source === "ARTWORK") return { source: "ARTWORK" };
  if (source === "CUSTOM" && /^#[0-9a-f]{6}$/i.test(srgb)) {
    return { source: "CUSTOM", srgb: srgb.toUpperCase() };
  }
  throw new Error("Saved Composition contains an invalid color choice");
}
function productSpec(preferences) {
  const signTypes = new Set([
    "Channel Letters",
    "Channel Shape (Beta)",
    "Cabinet/Lightbox Sign",
    "Dimensional Letters",
    "Vinyl (Beta)",
    "Monument Sign (Beta)",
    "Pylon Sign (Beta)",
    "Vehicle Wrap (Beta)",
    "Window Graphics (Beta)",
    "Wall Mural (Beta)",
    "Banner (Beta)",
    "Blade Sign (Beta)",
  ]);
  const lightModes = new Set([
    "Front-lit",
    "Halo",
    "Combination",
    "Non-illuminated",
  ]);
  const materials = new Set(["Acrylic", "Polycarbonate", "Aluminum"]);
  if (
    !signTypes.has(preferences.signType) ||
    !lightModes.has(preferences.lighting) ||
    !materials.has(preferences.material) ||
    !["Flush Mount", "Raceway Mount", "Backer Mount"].includes(
      preferences.mount,
    )
  ) {
    throw new Error("Saved Composition has an unsupported sign selection");
  }
  if (preferences.mount === "Backer Mount") {
    throw new Error(
      "The product currently requires a backer color before Backer Mount",
    );
  }
  const illuminated =
    preferences.ledEnabled === true &&
    preferences.lighting !== "Non-illuminated";
  return {
    signType: preferences.signType,
    fabrication: "Fabricate only the selected sign construction",
    material: preferences.material,
    mounting: preferences.mount,
    lighting: illuminated ? preferences.lighting : "Non-illuminated",
    face: {
      enabled: preferences.faceEnabled === true,
      color: validColor(preferences.faceSource, preferences.faceColor),
    },
    return: {
      enabled: preferences.returnEnabled === true,
      color: validColor(preferences.returnSource, preferences.returnColor),
    },
    led: {
      enabled: illuminated,
      color: validColor(preferences.ledSource, preferences.ledColor),
    },
    backer: { enabled: false },
  };
}
async function canonicalImage(bytes) {
  return sharp(bytes, {
    failOn: "error",
    limitInputPixels: 40_000_000,
    density: 144,
  })
    .rotate()
    .png()
    .toBuffer();
}
async function placementReference(cleanPlate, artwork, placement) {
  const cleanSize = await sharp(cleanPlate).metadata();
  if (!cleanSize.width || !cleanSize.height)
    throw new Error("Clean plate is invalid");
  const targetWidth = Math.max(
    1,
    Math.round(cleanSize.width * placement.widthRatio),
  );
  const placed = await sharp(artwork)
    .resize({ width: targetWidth, withoutEnlargement: false })
    .rotate(placement.rotationDegrees, { background: "#00000000" })
    .png()
    .toBuffer();
  const artworkSize = await sharp(placed).metadata();
  const left = Math.round(
    cleanSize.width * placement.centerX - artworkSize.width / 2,
  );
  const top = Math.round(
    cleanSize.height * placement.centerY - artworkSize.height / 2,
  );
  if (
    left < 0 ||
    top < 0 ||
    left + artworkSize.width > cleanSize.width ||
    top + artworkSize.height > cleanSize.height
  ) {
    throw new Error("The current artwork placement is outside the clean plate");
  }
  return sharp(cleanPlate)
    .composite([{ input: placed, left, top }])
    .png()
    .toBuffer();
}

const source = JSON.parse(
  await readFile(path.join(sourceDir, "manifest.json"), "utf8"),
);
if (
  source.kind !== "TASK22_REAL_PAGE_INPUT" ||
  source.projectId !== "11" ||
  source.signId !== "39" ||
  source.photoVersionId !== "20" ||
  source.paidCallMade !== false ||
  source.cloudWriteMade !== false ||
  source.composition?.nightView !== true
) {
  throw new Error(
    "Real Sign 5 source manifest is invalid or Night View is not selected",
  );
}
const originalClean = await readFile(
  path.join(sourceDir, source.cleanPlate.filename),
);
const originalArtwork = await readFile(
  path.join(sourceDir, source.artwork.filename),
);
if (
  sha(originalClean) !== source.cleanPlate.hash ||
  sha(originalArtwork) !== source.artwork.hash
) {
  throw new Error(
    "Real source bytes no longer match the authenticated product asset hashes",
  );
}
const [cleanPlate, artwork] = await Promise.all([
  canonicalImage(originalClean),
  canonicalImage(originalArtwork),
]);
const placement = source.placement;
const spec = productSpec(source.composition);
const reference = await placementReference(cleanPlate, artwork, placement);
const prompt = buildMockupPrompt(spec, placement, "NIGHT").text;
const route = JSON.parse(
  await readFile(path.join(here, "model-route.snapshot.json"), "utf8"),
);
const endpoint = new URL(route.endpoint);
if (
  route.routeKey !== "image.mockup.generate" ||
  route.provider !== "GOOGLE" ||
  route.purpose !== "SIGN_MOCKUP" ||
  route.status !== "PENDING_EVALUATION" ||
  route.evaluated !== false ||
  endpoint.protocol !== "https:" ||
  endpoint.hostname !== "generativelanguage.googleapis.com" ||
  endpoint.pathname !== `/v1beta/models/${route.modelId}:generateContent` ||
  endpoint.search ||
  endpoint.hash ||
  endpoint.username ||
  endpoint.password
) {
  throw new Error("Candidate route snapshot is invalid");
}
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
const candidateDir = path.join(sourceDir, "night-candidate");
await mkdir(candidateDir, { recursive: true, mode: 0o700 });
const paidMarkerPath = path.join(candidateDir, "paid-attempt.json");
const manifest = {
  kind: "TASK22_REAL_NIGHT_CANDIDATE",
  preparedAtUtc: new Date().toISOString(),
  sourceInputManifest: path.join(sourceDir, "manifest.json"),
  projectId: source.projectId,
  signId: source.signId,
  photoVersionId: source.photoVersionId,
  cleanupVersionId: source.cleanupVersionId,
  artworkVersionId: source.artworkVersionId,
  mode: "NIGHT",
  modelId: route.modelId,
  routeStatusAtPreparation: route.status,
  spec,
  placement,
  hashes: {
    cleanPlateOriginal: source.cleanPlate.hash,
    artworkOriginal: source.artwork.hash,
    cleanPlateCanonical: sha(cleanPlate),
    artworkCanonical: sha(artwork),
    placementReference: sha(reference),
    prompt: sha(prompt),
    requestBody: sha(requestBody),
  },
  paidCallMade: false,
  cloudWriteMade: false,
};
const manifestPath = path.join(candidateDir, "manifest.json");
if (!send) {
  try {
    await access(paidMarkerPath);
    throw new Error("A paid attempt exists; do not overwrite its manifest");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  await Promise.all([
    writeFile(
      path.join(candidateDir, "clean-plate-canonical.png"),
      cleanPlate,
      { mode: 0o600 },
    ),
    writeFile(path.join(candidateDir, "artwork-canonical.png"), artwork, {
      mode: 0o600,
    }),
    writeFile(path.join(candidateDir, "placement-reference.png"), reference, {
      mode: 0o600,
    }),
    writeFile(path.join(candidateDir, "prompt.txt"), prompt, { mode: 0o600 }),
    writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, {
      mode: 0o600,
    }),
  ]);
  console.log(
    JSON.stringify({
      candidateDir,
      mode: "NIGHT",
      photoVersionId: source.photoVersionId,
      cleanupVersionId: source.cleanupVersionId,
      artworkVersionId: source.artworkVersionId,
      hashes: manifest.hashes,
      paidCallMade: false,
    }),
  );
  process.exit(0);
}

const prepared = JSON.parse(await readFile(manifestPath, "utf8"));
if (
  prepared.kind !== manifest.kind ||
  prepared.hashes?.requestBody !== manifest.hashes.requestBody ||
  prepared.hashes?.prompt !== manifest.hashes.prompt ||
  prepared.paidCallMade !== false
) {
  throw new Error("Prepared real NIGHT request has changed; --send is refused");
}
// Created before fetch. A timeout may still have been billed, so the marker
// must not be deleted or reused for another paid attempt.
const marker = await open(paidMarkerPath, "wx", 0o600);
try {
  await marker.writeFile(
    `${JSON.stringify({
      requestBodySha256: manifest.hashes.requestBody,
      startedAtUtc: new Date().toISOString(),
    })}\n`,
  );
} finally {
  await marker.close();
}
const startedAt = Date.now();
try {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": process.env.GEMINI_API_KEY,
    },
    body: requestBody,
    signal: AbortSignal.timeout(180_000),
    redirect: "error",
    cache: "no-store",
  });
  manifest.httpStatus = response.status;
  manifest.elapsedMs = Date.now() - startedAt;
  manifest.paidCallMade = true;
  if (!response.ok)
    throw new Error(`Provider returned HTTP ${response.status}`);
  const result = await response.json();
  const imageParts = result.candidates?.[0]?.content?.parts?.filter(
    (part) => part.inlineData,
  );
  if (result.candidates?.length !== 1 || imageParts?.length !== 1) {
    throw new Error("Provider did not return exactly one image");
  }
  const { mimeType, data } = imageParts[0].inlineData;
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(mimeType) ||
    typeof data !== "string"
  ) {
    throw new Error("Provider image MIME or bytes are invalid");
  }
  const output = Buffer.from(data, "base64");
  const metadata = await sharp(output).metadata();
  if (!metadata.width || !metadata.height)
    throw new Error("Provider image could not be decoded");
  const extension = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
  }[mimeType];
  const filename = `candidate.${extension}`;
  await writeFile(path.join(candidateDir, filename), output, { mode: 0o600 });
  manifest.result = "CANDIDATE_SAVED_UNREVIEWED";
  manifest.output = {
    filename,
    mimeType,
    widthPixels: metadata.width,
    heightPixels: metadata.height,
    hash: sha(output),
  };
  manifest.usage = Object.fromEntries(
    ["promptTokenCount", "candidatesTokenCount", "totalTokenCount"]
      .filter((key) => Number.isSafeInteger(result.usageMetadata?.[key]))
      .map((key) => [key, result.usageMetadata[key]]),
  );
} catch (error) {
  manifest.paidCallMade = true;
  manifest.elapsedMs ??= Date.now() - startedAt;
  manifest.result ??= "REQUEST_FAILED_OR_UNCONFIRMED";
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, {
    mode: 0o600,
  });
  throw error;
}
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, {
  mode: 0o600,
});
console.log(
  JSON.stringify({
    candidateDir,
    result: manifest.result,
    output: manifest.output,
    usage: manifest.usage,
    elapsedMs: manifest.elapsedMs,
  }),
);

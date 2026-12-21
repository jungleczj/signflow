#!/usr/bin/env node
// Local candidate evaluation only. It does not read or write Supabase and
// never changes the Model Registry. A paid call needs --send and an opt-in env.
import { createHash } from "node:crypto";
import { readFile, mkdir, open, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";
import { buildMockupPrompt } from "../../../packages/vertical-signage/src/mockup-prompt.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const storefrontDir = path.resolve(
  here,
  "../../../.scratch/phase-0-validation/evidence/synthetic-storefront-spike",
);
const route = JSON.parse(
  await readFile(path.join(here, "model-route.snapshot.json"), "utf8"),
);
const sourceManifest = JSON.parse(
  await readFile(path.join(storefrontDir, "manifest.json"), "utf8"),
);
const cases = {
  "front-day": {
    fixture: "storefront-day-front.png",
    mode: "DAY",
    placement: {
      centerX: 0.5,
      centerY: 0.285,
      widthRatio: 0.38,
      rotationDegrees: 0,
    },
  },
  "right-day": {
    fixture: "storefront-day-right.png",
    mode: "DAY",
    placement: {
      centerX: 0.48,
      centerY: 0.29,
      widthRatio: 0.38,
      rotationDegrees: 0,
    },
  },
  "front-night": {
    fixture: "storefront-day-front.png",
    mode: "NIGHT",
    placement: {
      centerX: 0.5,
      centerY: 0.285,
      widthRatio: 0.38,
      rotationDegrees: 0,
    },
  },
};

const args = process.argv.slice(2);
const caseName = args[args.indexOf("--case") + 1];
if (!Object.hasOwn(cases, caseName)) {
  throw new Error("Use --case front-day|right-day|front-night");
}
const send = args.includes("--send");
if (send && process.env.MOCKUP_EVAL_PAID_CALL !== "I_CONFIRM_ONE_CANDIDATE") {
  throw new Error(
    "A paid request needs MOCKUP_EVAL_PAID_CALL=I_CONFIRM_ONE_CANDIDATE",
  );
}
if (send && !process.env.GEMINI_API_KEY) {
  throw new Error("GEMINI_API_KEY is missing");
}
if (
  route.routeKey !== "image.mockup.generate" ||
  route.provider !== "GOOGLE" ||
  route.purpose !== "SIGN_MOCKUP" ||
  route.status !== "PENDING_EVALUATION" ||
  route.evaluated !== false ||
  !/^[a-zA-Z0-9._-]+$/.test(route.modelId)
) {
  throw new Error("Snapshot is not a pending candidate route");
}
const endpoint = new URL(route.endpoint);
if (
  endpoint.protocol !== "https:" ||
  endpoint.hostname !== "generativelanguage.googleapis.com" ||
  endpoint.pathname !== `/v1beta/models/${route.modelId}:generateContent` ||
  endpoint.search ||
  endpoint.hash ||
  endpoint.username ||
  endpoint.password
) {
  throw new Error("Invalid candidate endpoint");
}

const testCase = cases[caseName];
const fixtureRecord = [sourceManifest.master, ...sourceManifest.variants].find(
  (item) => item.fixture === testCase.fixture,
);
const cleanPlate = await readFile(path.join(storefrontDir, testCase.fixture));
const cleanHash = sha(cleanPlate);
if (fixtureRecord?.sha256 !== `sha256:${cleanHash}`) {
  throw new Error("Frozen source fixture hash mismatch");
}
const cleanMeta = await sharp(cleanPlate).metadata();
if (!cleanMeta.width || !cleanMeta.height) {
  throw new Error("Invalid clean plate");
}

// Synthetic vector artwork only: no customer logo or external asset.
const artworkSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="880" height="170" viewBox="0 0 880 170">
  <path fill="#111111" fill-rule="evenodd" d="M84 5a80 80 0 1 1 0 160A80 80 0 0 1 84 5Zm0 39a41 41 0 1 0 0 82 41 41 0 0 0 0-82Z"/>
  <text x="180" y="126" font-family="Arial, sans-serif" font-size="116" font-weight="700" letter-spacing="-6" fill="#111111">SIGNFLOW</text>
</svg>`);
const artwork = await sharp(artworkSvg).png().toBuffer();
const placement = testCase.placement;
const targetWidth = Math.round(cleanMeta.width * placement.widthRatio);
const placedArtwork = await sharp(artwork)
  .resize({ width: targetWidth, withoutEnlargement: false })
  .rotate(placement.rotationDegrees, { background: "#00000000" })
  .png()
  .toBuffer();
const placedMeta = await sharp(placedArtwork).metadata();
const left = Math.round(
  cleanMeta.width * placement.centerX - placedMeta.width / 2,
);
const top = Math.round(
  cleanMeta.height * placement.centerY - placedMeta.height / 2,
);
if (
  left < 0 ||
  top < 0 ||
  left + placedMeta.width > cleanMeta.width ||
  top + placedMeta.height > cleanMeta.height
) {
  throw new Error("Placement outside clean plate");
}
const placementReference = await sharp(cleanPlate)
  .composite([{ input: placedArtwork, left, top }])
  .png()
  .toBuffer();

const selectedColor = { source: "CUSTOM", srgb: "#742A95" };
const spec = {
  signType: "Channel Letters",
  fabrication: "Individual dimensional channel letters",
  material: "Aluminum",
  mounting: "Flush Mount",
  lighting: "Halo",
  face: { enabled: true, color: selectedColor },
  return: { enabled: true, color: { source: "CUSTOM", srgb: "#000000" } },
  led: { enabled: true, color: selectedColor },
  backer: { enabled: false },
};
const prompt = buildMockupPrompt(spec, placement, testCase.mode).text;
const parts = [
  { text: prompt },
  { text: "CLEAN_PLATE image:" },
  imagePart(cleanPlate, "image/png"),
  { text: "ARTWORK image:" },
  imagePart(artwork, "image/png"),
  { text: "PLACEMENT_REFERENCE image:" },
  imagePart(placementReference, "image/png"),
];
const requestBody = JSON.stringify({
  contents: [{ role: "user", parts }],
  generationConfig: { responseModalities: ["IMAGE"] },
});
const outDir = path.join(here, "runs", caseName);
await mkdir(outDir, { recursive: true });
await Promise.all([
  writeFile(path.join(outDir, "artwork.png"), artwork),
  writeFile(path.join(outDir, "placement-reference.png"), placementReference),
  writeFile(path.join(outDir, "prompt.txt"), prompt),
]);
const manifest = {
  kind: "SIGN_MOCKUP_CANDIDATE",
  caseName,
  modelId: route.modelId,
  routeStatusAtPreparation: route.status,
  sourceFixtureStatus: sourceManifest.status,
  sourceVariantReviewStatus: sourceManifest.consistencyReview.status,
  mode: testCase.mode,
  spec,
  placement,
  dimensions: { width: cleanMeta.width, height: cleanMeta.height },
  sha256: {
    cleanPlate: cleanHash,
    artwork: sha(artwork),
    placementReference: sha(placementReference),
    prompt: sha(prompt),
    requestBody: sha(requestBody),
  },
  paidCallMade: false,
};
if (send) {
  // The exclusive marker prevents a second paid submission for an identical
  // case, including after a timeout with an ambiguous provider outcome.
  const attempt = await open(path.join(outDir, "paid-attempt.json"), "wx");
  try {
    await attempt.writeFile(
      `${JSON.stringify({ caseName, requestBodySha256: manifest.sha256.requestBody, startedAtUtc: new Date().toISOString() })}\n`,
    );
  } finally {
    await attempt.close();
  }
  // A request may be billed even if the connection later times out.
  manifest.paidCallMade = true;
  const startedAt = Date.now();
  let response;
  try {
    response = await fetch(endpoint, {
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
    const elapsedMs = Date.now() - startedAt;
    manifest.httpStatus = response.status;
    manifest.elapsedMs = elapsedMs;
    if (!response.ok) {
      manifest.result = "PROVIDER_HTTP_ERROR";
      throw new Error(`Provider HTTP ${response.status}`);
    }
    const body = await response.json();
    const imageParts = body.candidates?.[0]?.content?.parts?.filter(
      (part) => part.inlineData,
    );
    if (body.candidates?.length !== 1 || imageParts?.length !== 1) {
      manifest.result = "INVALID_IMAGE_RESPONSE";
      throw new Error("Expected one candidate and one image");
    }
    const { mimeType, data } = imageParts[0].inlineData;
    if (!["image/png", "image/jpeg", "image/webp"].includes(mimeType)) {
      manifest.result = "INVALID_IMAGE_FORMAT";
      throw new Error("Unexpected output MIME type");
    }
    const rendered = Buffer.from(data, "base64");
    const renderMeta = await sharp(rendered).metadata();
    if (!renderMeta.width || !renderMeta.height) {
      manifest.result = "INVALID_IMAGE_BYTES";
      throw new Error("Output image cannot be decoded");
    }
    const extension = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    }[mimeType];
    await writeFile(path.join(outDir, `candidate.${extension}`), rendered);
    manifest.result = "CANDIDATE_SAVED_UNREVIEWED";
    manifest.output = {
      file: `candidate.${extension}`,
      mimeType,
      width: renderMeta.width,
      height: renderMeta.height,
      sha256: sha(rendered),
    };
    manifest.usage = Object.fromEntries(
      ["promptTokenCount", "candidatesTokenCount", "totalTokenCount"]
        .filter((key) => Number.isSafeInteger(body.usageMetadata?.[key]))
        .map((key) => [key, body.usageMetadata[key]]),
    );
  } catch (error) {
    manifest.result ??= "REQUEST_FAILED_OR_TIMED_OUT";
    manifest.elapsedMs ??= Date.now() - startedAt;
    await writeManifest();
    throw error;
  }
}
await writeManifest();
console.log(
  JSON.stringify({
    caseName,
    outDir,
    paidCallMade: manifest.paidCallMade,
    result: manifest.result ?? "INPUTS_PREPARED_ONLY",
    sha256: manifest.sha256,
    output: manifest.output ?? null,
    usage: manifest.usage ?? null,
  }),
);

function imagePart(bytes, mimeType) {
  return { inlineData: { mimeType, data: bytes.toString("base64") } };
}
function sha(value) {
  return createHash("sha256").update(value).digest("hex");
}
async function writeManifest() {
  await writeFile(
    path.join(outDir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
}

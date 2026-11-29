#!/usr/bin/env node
// One bounded call per frozen synthetic diagnostic; never changes Registry.
import { createHash } from "node:crypto";
import { open, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "../../../../apps/web/node_modules/sharp/lib/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const id = process.argv[2];
const recovery = process.argv[3] === "--send-after-local-dns";
const send = process.argv[3] === "--send" || recovery;
if (!id || process.argv.length !== (send ? 4 : 3))
  throw new Error("Usage: node send-expanded-once.mjs <case-id> [--send|--send-after-local-dns]");
const sha = (value) => createHash("sha256").update(value).digest("hex");
const manifest = JSON.parse(
  await readFile(path.join(here, "expanded-manifest.json"), "utf8"),
);
const sample = manifest.cases.find((entry) => entry.id === id);
if (
  !sample ||
  !["OBSERVED_SYNTHETIC_DEFECT", "PROVISIONAL_VISUAL_LABEL"].includes(
    sample.gold.status,
  )
)
  throw new Error("Only a frozen synthetic diagnostic may be sent");
const promptSource = await readFile(
  path.join(root, manifest.promptSource),
  "utf8",
);
if (sha(promptSource) !== manifest.promptSourceSha256)
  throw new Error("Frozen prompt changed");
const caseManifestBytes = await readFile(
  path.join(root, manifest.caseManifest),
);
if (sha(caseManifestBytes) !== manifest.caseManifestSha256)
  throw new Error("Frozen case specification changed");
const caseManifest = JSON.parse(caseManifestBytes.toString("utf8"));
if (
  caseManifest.sourceFixtureStatus !== "SYNTHETIC_SPIKE_ONLY" ||
  caseManifest.qualifiesAsProductionEvaluation !== false
)
  throw new Error("Case provenance invalid");
const prompt = /set prompt_template = \$prompt\$\n([\s\S]*?)\n\$prompt\$/m.exec(
  promptSource,
)?.[1];
if (!prompt || prompt.length > 8000) throw new Error("Frozen prompt invalid");
const routeSource = await readFile(
  path.join(root, "supabase/schemas/113_mockup_ai_visual_review.sql"),
  "utf8",
);
const modelId =
  /'image\.mockup\.visual_review', 'GOOGLE', '([a-z0-9.-]+)',\s*\n\s*'SIGN_MOCKUP_VISUAL_REVIEW', 'PENDING_EVALUATION'/m.exec(
    routeSource,
  )?.[1];
if (!modelId) throw new Error("Pending model changed");

async function modelImage(asset) {
  const raw = await readFile(path.join(root, asset.path));
  if (sha(raw) !== asset.sha256) throw new Error("Frozen image changed");
  const image = sharp(raw, { failOn: "error", limitInputPixels: 40_000_000 });
  const meta = await image.metadata();
  if (meta.format !== "png" || (meta.pages ?? 1) !== 1)
    throw new Error("Expected frozen PNG");
  return await image
    .rotate()
    .resize({
      width: 1024,
      height: 1024,
      fit: "inside",
      withoutEnlargement: true,
    })
    .png()
    .toBuffer();
}
const labels = ["CLEAN_PLATE", "ARTWORK", "DAY_CANDIDATE", "NIGHT_CANDIDATE"];
const images = await Promise.all(
  ["cleanPlate", "artwork", "day", "night"].map((key) =>
    modelImage(sample.assets[key]),
  ),
);
const imageBytes = images.reduce((sum, item) => sum + item.length, 0);
if (imageBytes > 8 * 1024 * 1024)
  throw new Error("Images exceed Registry limit");
const spec = caseManifest.spec;
const target = {
  signType: spec.signType,
  lighting: spec.lighting,
  mounting: spec.mounting,
  face: spec.face,
  return: spec.return,
  backer: spec.backer,
  led: spec.led,
  placement: caseManifest.placement,
  nightRequested: true,
};
const parts = [{ text: `${prompt}\nTARGET: ${JSON.stringify(target)}` }];
for (let index = 0; index < labels.length; index++) {
  parts.push({ text: `${labels[index]}:` });
  parts.push({
    inlineData: {
      mimeType: "image/png",
      data: images[index].toString("base64"),
    },
  });
}
const checkNames = [
  "artworkIdentity",
  "oldSignRemoved",
  "dayLightsOff",
  "nightSignPresent",
  "sceneConsistency",
  "returnAppearance",
];
const checkSchema = { type: "STRING", enum: ["PASS", "FAIL", "UNCERTAIN"] };
const responseSchema = {
  type: "OBJECT",
  properties: {
    verdict: { type: "STRING", enum: ["PASS", "REJECT", "UNCERTAIN"] },
    confidence: { type: "NUMBER" },
    checks: {
      type: "OBJECT",
      properties: Object.fromEntries(
        checkNames.map((name) => [name, checkSchema]),
      ),
      required: checkNames,
    },
  },
  required: ["verdict", "confidence", "checks"],
};
const body = JSON.stringify({
  contents: [{ role: "user", parts }],
  generationConfig: {
    temperature: 0,
    maxOutputTokens: 2048,
    responseMimeType: "application/json",
    responseSchema,
  },
});
const requestSha256 = sha(body);
if (!send) {
  console.log(
    JSON.stringify({
      status: "DRY_RUN_ONLY",
      id,
      modelId,
      requestSha256,
      imageBytes,
      imageMimeTypes: labels.map(() => "image/png"),
    }),
  );
  process.exit(0);
}
if (process.env.VISUAL_REVIEW_EVAL_SEND !== "I_CONFIRM_ONE_SYNTHETIC_CASE")
  throw new Error("Explicit one-call switch required");
if (recovery) {
  if (sample.gold.status !== "PROVISIONAL_VISUAL_LABEL")
    throw new Error("Only the DNS-blocked provisional case may recover");
  const prior = JSON.parse(
    await readFile(path.join(here, `paid-attempt-${id}.json`), "utf8"),
  );
  if (prior.requestSha256 !== requestSha256)
    throw new Error("Prior request hash changed");
}
const env = await readFile(path.join(root, "apps/web/.env.local"), "utf8");
const value = /^GEMINI_API_KEY=(.*)$/m.exec(env)?.[1]?.trim();
const apiKey = value?.replace(/^(["'])(.*)\1$/, "$2");
if (!apiKey) throw new Error("Credential unavailable");
const marker = await open(
  path.join(
    here,
    `paid-attempt-${id}${recovery ? "-proxy-recovery" : ""}.json`,
  ),
  "wx",
);
await marker.writeFile(
  `${JSON.stringify({
    id,
    modelId,
    requestSha256,
    startedAtUtc: new Date().toISOString(),
  })}\n`,
);
await marker.close();
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 30_000);
const started = Date.now();
try {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body,
      signal: controller.signal,
      redirect: "error",
      cache: "no-store",
    },
  );
  if (!response.ok) throw new Error(`Provider HTTP ${response.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 8192) throw new Error("Response exceeds Registry limit");
    chunks.push(chunk);
  }
  const envelope = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const answer = envelope?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof answer !== "string") throw new Error("No structured answer");
  const parsed = JSON.parse(answer);
  if (
    !responseSchema.properties.verdict.enum.includes(parsed.verdict) ||
    !Number.isFinite(parsed.confidence) ||
    parsed.confidence < 0 ||
    parsed.confidence > 1 ||
    checkNames.some((name) => !checkSchema.enum.includes(parsed.checks?.[name]))
  )
    throw new Error("Invalid structured answer");
  const safe = {
    id,
    modelId,
    requestSha256,
    outputSha256: sha(answer),
    verdict: parsed.verdict,
    confidence: parsed.confidence,
    checks: Object.fromEntries(
      checkNames.map((name) => [name, parsed.checks[name]]),
    ),
    usage: Object.fromEntries(
      ["promptTokenCount", "candidatesTokenCount", "totalTokenCount"]
        .filter((key) => Number.isSafeInteger(envelope?.usageMetadata?.[key]))
        .map((key) => [key, envelope.usageMetadata[key]]),
    ),
    elapsedMs: Date.now() - started,
  };
  await writeFile(
    path.join(here, `result-${id}.json`),
    `${JSON.stringify(safe)}\n`,
    { flag: "wx" },
  );
  const gold = sample.gold;
  console.log(
    JSON.stringify({
      status: "SYNTHETIC_DIAGNOSTIC_ONLY",
      id,
      goldStatus: gold.status,
      verdict: safe.verdict,
      confidence: safe.confidence,
      requiredChecks: Object.fromEntries(
        Object.keys(gold.requiredChecks).map((name) => [
          name,
          safe.checks[name],
        ]),
      ),
      matchesGold:
        safe.verdict === gold.verdict &&
        Object.entries(gold.requiredChecks).every(
          ([name, expected]) => safe.checks[name] === expected,
        ),
      elapsedMs: safe.elapsedMs,
      approvalEligible: false,
    }),
  );
} catch (error) {
  console.error(
    `Evaluation outcome unconfirmed: ${error instanceof Error ? error.message : "unknown"}. Do not retry automatically.`,
  );
  process.exitCode = 1;
} finally {
  clearTimeout(timer);
}

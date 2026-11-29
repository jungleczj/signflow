#!/usr/bin/env node
// One bounded candidate evaluation. Dry-run by default; never changes Registry.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { open, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "../../../../apps/web/node_modules/sharp/lib/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const send = process.argv.length === 3 && ["--send", "--send-after-local-dns-failure"].includes(process.argv[2]);
if (process.argv.length !== (send ? 3 : 2))
  throw new Error("Usage: node send-once.mjs [--send|--send-after-local-dns-failure]");
const afterLocalDnsFailure = process.argv[2] === "--send-after-local-dns-failure";
const sha = (value) => createHash("sha256").update(value).digest("hex");
const manifest = JSON.parse(await readFile(path.join(here, "manifest.json"), "utf8"));
if (manifest.cases.length !== 1 || manifest.purpose !== "VISUAL_REVIEW_CANDIDATE_SCREEN_ONLY")
  throw new Error("This script permits exactly one frozen synthetic case");
const sample = manifest.cases[0];
const promptSource = await readFile(path.join(root, manifest.promptSource), "utf8");
if (sha(promptSource) !== manifest.promptSourceSha256)
  throw new Error("Prompt source changed; freeze a new evaluation version");
const prompt = /set prompt_template = \$prompt\$\n([\s\S]*?)\n\$prompt\$/m.exec(promptSource)?.[1];
if (!prompt || prompt.length > 8000) throw new Error("Frozen prompt is invalid");
const routeSource = await readFile(path.join(root, "supabase/schemas/113_mockup_ai_visual_review.sql"), "utf8");
const route = /'image\.mockup\.visual_review', 'GOOGLE', '([a-z0-9.-]+)',\s*\n\s*'SIGN_MOCKUP_VISUAL_REVIEW', 'PENDING_EVALUATION'/m.exec(routeSource);
if (!route) throw new Error("Pending route definition changed");
const modelId = route[1];
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent`;
const candidate = JSON.parse(await readFile(path.join(root, sample.candidateManifest), "utf8"));
if (candidate.sourceFixtureStatus !== "SYNTHETIC_SPIKE_ONLY")
  throw new Error("Only the non-private synthetic fixture is permitted");

async function normalized(asset) {
  const bytes = await readFile(path.join(root, asset.path));
  if (sha(bytes) !== asset.sha256) throw new Error(`Frozen asset changed: ${asset.path}`);
  const image = sharp(bytes, { failOn: "error", limitInputPixels: 40_000_000 });
  const metadata = await image.metadata();
  if ((metadata.pages ?? 1) !== 1 || !["png", "jpeg"].includes(metadata.format))
    throw new Error("Invalid frozen image");
  const resized = image.rotate().resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true });
  return metadata.format === "png"
    ? { bytes: await resized.png().toBuffer(), mimeType: "image/png" }
    : { bytes: await resized.jpeg({ quality: 78 }).toBuffer(), mimeType: "image/jpeg" };
}
const [clean, artwork, day] = await Promise.all([
  normalized(sample.assets.cleanPlate),
  normalized(sample.assets.artwork),
  normalized(sample.assets.day),
]);
if (clean.bytes.length + artwork.bytes.length + day.bytes.length > 8 * 1024 * 1024)
  throw new Error("Review input exceeds Registry limit");
const target = {
  signType: candidate.spec.signType,
  lighting: candidate.spec.lighting,
  mounting: candidate.spec.mounting,
  face: candidate.spec.face,
  return: candidate.spec.return,
  backer: candidate.spec.backer,
  led: candidate.spec.led,
  placement: candidate.placement,
  nightRequested: false,
};
const parts = [{ text: `${prompt}\nTARGET: ${JSON.stringify(target)}` }];
for (const [label, image] of [["CLEAN_PLATE", clean], ["ARTWORK", artwork], ["DAY_CANDIDATE", day]]) {
  parts.push({ text: `${label}:` });
  parts.push({ inlineData: { mimeType: image.mimeType, data: image.bytes.toString("base64") } });
}
const responseSchema = {
  type: "OBJECT",
  properties: {
    verdict: { type: "STRING", enum: ["PASS", "REJECT", "UNCERTAIN"] },
    confidence: { type: "NUMBER" },
    checks: {
      type: "OBJECT",
      properties: Object.fromEntries(
        ["artworkIdentity", "oldSignRemoved", "dayLightsOff", "nightSignPresent", "sceneConsistency", "returnAppearance"]
          .map((name) => [name, { type: "STRING", enum: ["PASS", "FAIL", "UNCERTAIN"] }]),
      ),
      required: ["artworkIdentity", "oldSignRemoved", "dayLightsOff", "nightSignPresent", "sceneConsistency", "returnAppearance"],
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
const requestHash = sha(body);
const summary = {
  caseId: sample.id,
  modelId,
  promptSha256: sha(prompt),
  requestSha256: requestHash,
  imageMimeTypes: [clean.mimeType, artwork.mimeType, day.mimeType],
  imageHashes: [sha(clean.bytes), sha(artwork.bytes), sha(day.bytes)],
  inputBytes: clean.bytes.length + artwork.bytes.length + day.bytes.length,
};
if (!send) {
  console.log(JSON.stringify({ status: "DRY_RUN_ONLY", ...summary }));
  process.exit(0);
}
if (process.env.VISUAL_REVIEW_EVAL_SEND !== "I_CONFIRM_ONE_SYNTHETIC_CASE")
  throw new Error("Explicit one-call evaluation switch is required");
const env = await readFile(path.join(root, "apps/web/.env.local"), "utf8");
const value = /^GEMINI_API_KEY=(.*)$/m.exec(env)?.[1]?.trim();
const apiKey = value?.replace(/^(["'])(.*)\1$/, "$2");
if (!apiKey) throw new Error("GEMINI_API_KEY unavailable");
if (afterLocalDnsFailure) {
  await readFile(path.join(here, "paid-attempt.json"), "utf8");
  // The first run failed at local DNS resolution before any provider socket.
  // Preserve that marker and use a separate exclusive marker for this retry.
}
const attempt = await open(
  path.join(here, afterLocalDnsFailure ? "paid-attempt-after-local-dns.json" : "paid-attempt.json"),
  "wx",
);
await attempt.writeFile(`${JSON.stringify({ ...summary, startedAtUtc: new Date().toISOString() })}\n`);
await attempt.close();

const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 30_000);
const started = Date.now();
try {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
    body,
    signal: controller.signal,
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Provider HTTP ${response.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 8192) throw new Error("Provider response exceeds Registry limit");
    chunks.push(chunk);
  }
  const envelope = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const answer = envelope?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof answer !== "string") throw new Error("Provider returned no structured answer");
  const result = JSON.parse(answer);
  const checkNames = responseSchema.properties.checks.required;
  if (!responseSchema.properties.verdict.enum.includes(result.verdict) ||
      !Number.isFinite(result.confidence) || result.confidence < 0 || result.confidence > 1 ||
      checkNames.some((name) => !responseSchema.properties.checks.properties[name].enum.includes(result.checks?.[name])))
    throw new Error("Invalid reviewer schema response");
  const safe = {
    id: sample.id,
    modelId,
    requestSha256: requestHash,
    outputSha256: sha(answer),
    verdict: result.verdict,
    confidence: result.confidence,
    checks: Object.fromEntries(checkNames.map((name) => [name, result.checks[name]])),
    usage: Object.fromEntries(["promptTokenCount", "candidatesTokenCount", "totalTokenCount"]
      .filter((key) => Number.isSafeInteger(envelope?.usageMetadata?.[key]) && envelope.usageMetadata[key] >= 0)
      .map((key) => [key, envelope.usageMetadata[key]])),
    elapsedMs: Date.now() - started,
  };
  await writeFile(path.join(here, "result.json"), `${JSON.stringify(safe)}\n`, { flag: "wx" });
  const predictionsPath = path.join(here, "predictions.json");
  await writeFile(predictionsPath, `${JSON.stringify([{ id: safe.id, verdict: safe.verdict, checks: safe.checks }])}\n`, { flag: "wx" });
  const score = spawnSync(process.execPath, [path.join(here, "score.mjs"), predictionsPath], {
    encoding: "utf8",
    timeout: 10_000,
    maxBuffer: 4096,
  });
  if (score.error || ![0, 1].includes(score.status)) throw new Error("Candidate scorer failed");
  console.log(JSON.stringify({ status: "CANDIDATE_RESULT_SAVED", id: safe.id, verdict: safe.verdict, elapsedMs: safe.elapsedMs }));
  console.log(score.stdout.trim());
} catch (error) {
  console.error(`Evaluation outcome unconfirmed: ${error instanceof Error ? error.message : "unknown error"}. Do not retry automatically.`);
  process.exitCode = 1;
} finally {
  clearTimeout(timeout);
}

#!/usr/bin/env node
// Scores frozen, non-private visual-review predictions. It cannot approve a route.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
const manifest = JSON.parse(await readFile(path.join(here, "manifest.json"), "utf8"));
const predictionsPath = process.argv[2];
if (process.argv.length !== 3 || !predictionsPath) {
  console.error("Usage: node score.mjs <predictions.json>");
  process.exit(2);
}

async function hashFile(relative) {
  return createHash("sha256")
    .update(await readFile(path.join(root, relative)))
    .digest("hex");
}

if ((await hashFile(manifest.promptSource)) !== manifest.promptSourceSha256)
  throw new Error("Prompt source changed; freeze a new evaluation version");
for (const sample of manifest.cases) {
  const existing = JSON.parse(
    await readFile(path.join(root, sample.candidateManifest), "utf8"),
  );
  if (existing.sourceFixtureStatus !== "SYNTHETIC_SPIKE_ONLY")
    throw new Error(`Case ${sample.id} is not a synthetic fixture`);
  for (const asset of Object.values(sample.assets)) {
    if (asset && (await hashFile(asset.path)) !== asset.sha256)
      throw new Error(`Frozen input changed for ${sample.id}`);
  }
}

const predictions = JSON.parse(await readFile(predictionsPath, "utf8"));
if (!Array.isArray(predictions)) throw new Error("Expected an array of predictions");
const byId = new Map(predictions.map((prediction) => [prediction.id, prediction]));
if (byId.size !== predictions.length || byId.size !== manifest.cases.length)
  throw new Error("Predictions must contain each frozen case exactly once");

const results = manifest.cases.map((sample) => {
  const prediction = byId.get(sample.id);
  if (!prediction || typeof prediction !== "object")
    throw new Error(`Missing prediction for ${sample.id}`);
  const verdictCorrect = prediction.verdict === sample.gold.verdict;
  const checkResults = Object.entries(sample.gold.requiredChecks).map(
    ([check, expected]) => ({
      check,
      expected,
      actual: prediction.checks?.[check] ?? null,
      correct: prediction.checks?.[check] === expected,
    }),
  );
  return {
    id: sample.id,
    verdictCorrect,
    checkResults,
    passed: verdictCorrect && checkResults.every((result) => result.correct),
  };
});
const passed = results.filter((result) => result.passed).length;
console.log(
  JSON.stringify({
    status: "CANDIDATE_SCREEN_ONLY",
    evaluatedCases: results.length,
    passed,
    failed: results.length - passed,
    approvalEligible: false,
    missingCoverage: [
      "approved positive DAY/NIGHT pairs",
      "black backer rejection",
      "unlit small tagline rejection",
      "return color and geometry",
      "multiple walls and sign types",
      "qualified fixed set with reviewed provenance",
    ],
    results,
  }),
);
if (passed !== results.length) process.exitCode = 1;

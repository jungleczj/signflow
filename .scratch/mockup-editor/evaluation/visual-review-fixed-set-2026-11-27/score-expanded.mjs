#!/usr/bin/env node
// Scores additional synthetic diagnostics; never approves a production route.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../../..");
if (process.argv.length !== 3)
  throw new Error("Usage: node score-expanded.mjs <predictions.json>");
const manifest = JSON.parse(await readFile(path.join(here, "expanded-manifest.json"), "utf8"));
const digest = async (relative) => createHash("sha256")
  .update(await readFile(path.join(root, relative))).digest("hex");
if (await digest(manifest.promptSource) !== manifest.promptSourceSha256)
  throw new Error("Frozen prompt changed");
if (await digest(manifest.caseManifest) !== manifest.caseManifestSha256)
  throw new Error("Frozen case manifest changed");
const caseManifest = JSON.parse(await readFile(path.join(root, manifest.caseManifest), "utf8"));
if (caseManifest.sourceFixtureStatus !== "SYNTHETIC_SPIKE_ONLY" ||
    caseManifest.qualifiesAsProductionEvaluation !== false)
  throw new Error("Synthetic provenance invalid");
for (const sample of manifest.cases) {
  for (const asset of Object.values(sample.assets)) {
    if (await digest(asset.path) !== asset.sha256)
      throw new Error(`Frozen input changed for ${sample.id}`);
  }
}
const predictions = JSON.parse(await readFile(process.argv[2], "utf8"));
if (!Array.isArray(predictions) || predictions.length !== manifest.cases.length)
  throw new Error("Provide exactly one prediction for each case");
const byId = new Map(predictions.map((prediction) => [prediction.id, prediction]));
if (byId.size !== manifest.cases.length) throw new Error("Duplicate or missing predictions");
const results = manifest.cases.map((sample) => {
  const predicted = byId.get(sample.id);
  if (!predicted) throw new Error(`Missing ${sample.id}`);
  const checks = Object.entries(sample.gold.requiredChecks).map(([name, expected]) => ({
    name, expected, actual: predicted.checks?.[name] ?? null,
    correct: predicted.checks?.[name] === expected,
  }));
  return {
    id: sample.id,
    goldStatus: sample.gold.status,
    verdictCorrect: predicted.verdict === sample.gold.verdict,
    checks,
    passed: predicted.verdict === sample.gold.verdict && checks.every((item) => item.correct),
  };
});
console.log(JSON.stringify({
  status: "SYNTHETIC_DIAGNOSTIC_ONLY",
  evaluatedCases: results.length,
  passed: results.filter((item) => item.passed).length,
  approvalEligible: false,
  results,
}));
if (results.some((item) => !item.passed)) process.exitCode = 1;

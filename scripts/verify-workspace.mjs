import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const requiredScripts = [
  "lint",
  "format:check",
  "typecheck",
  "test",
  "build",
  "db:reset",
  "test:e2e",
];
const workspacePackages = [
  "apps/web/package.json",
  "apps/ingest-worker/package.json",
  "packages/opportunity-core/package.json",
  "packages/source-connectors/package.json",
  "packages/vertical-signage/package.json",
  "packages/test-fixtures/package.json",
];

function fail(message) {
  throw new Error(`Workspace verification failed: ${message}`);
}

function readJson(relativePath) {
  const path = resolve(root, relativePath);
  if (!existsSync(path)) {
    fail(`missing ${relativePath}`);
  }

  return JSON.parse(readFileSync(path, "utf8"));
}

const nodeMajor = Number.parseInt(process.versions.node.split(".")[0], 10);
if (!Number.isInteger(nodeMajor) || nodeMajor < 24) {
  fail(`Node.js 24+ is required; found ${process.versions.node}`);
}

const rootPackage = readJson("package.json");
if (rootPackage.packageManager !== "pnpm@11.19.0") {
  fail("packageManager must be exactly pnpm@11.19.0");
}

for (const script of requiredScripts) {
  if (
    typeof rootPackage.scripts?.[script] !== "string" ||
    rootPackage.scripts[script].length === 0
  ) {
    fail(`missing required root script: ${script}`);
  }
}

for (const workspacePackagePath of workspacePackages) {
  const workspacePackage = readJson(workspacePackagePath);
  if (workspacePackage.private !== true) {
    fail(`${workspacePackagePath} must set private to true`);
  }
}

if (!existsSync(resolve(root, "pnpm-lock.yaml"))) {
  fail("missing pnpm-lock.yaml");
}

console.log("Workspace verification passed.");

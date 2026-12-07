import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const requiredScripts = [
  "lint",
  "format:check",
  "typecheck",
  "test",
  "build",
  "db:validate",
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

function readJson(root, relativePath) {
  const path = resolve(root, relativePath);
  if (!existsSync(path)) {
    fail(`missing ${relativePath}`);
  }

  return JSON.parse(readFileSync(path, "utf8"));
}

function readText(root, relativePath) {
  const path = resolve(root, relativePath);
  if (!existsSync(path)) {
    fail(`missing ${relativePath}`);
  }
  return readFileSync(path, "utf8");
}

function verifyDataApiSchemas(config) {
  const match = /^\s*schemas\s*=\s*\[([^\]]*)\]/m.exec(config);
  if (!match) {
    fail("missing [api] schemas allowlist in supabase/config.toml");
  }
  const schemas = [...match[1].matchAll(/["']([^"']+)["']/g)].map(
    (entry) => entry[1],
  );
  const forbidden = schemas.find(
    (schema) =>
      schema === "private" ||
      schema.endsWith("_private") ||
      ["auth", "storage", "realtime"].includes(schema),
  );
  if (forbidden) {
    fail(`FORBIDDEN_DATA_API_SCHEMA: ${forbidden}`);
  }
}

function verifyDependencyBuildApprovals(config) {
  let inApprovals = false;
  for (const [index, line] of config.split(/\r?\n/).entries()) {
    if (/^allowBuilds:\s*(?:#.*)?$/.test(line)) {
      inApprovals = true;
      continue;
    }
    if (!inApprovals || /^\s*(?:#.*)?$/.test(line)) continue;
    if (/^\S/.test(line)) break;
    if (!/^\s+[^:#]+:\s*(?:true|false)\s*(?:#.*)?$/.test(line)) {
      fail(
        `DEPENDENCY_BUILD_APPROVAL: pnpm-workspace.yaml:${index + 1} ${line.trim()} must use an explicit boolean true or false`,
      );
    }
  }
}

export function verifyWorkspace({
  root = process.cwd(),
  nodeVersion = process.versions.node,
} = {}) {
  const nodeMajor = Number.parseInt(nodeVersion.split(".")[0], 10);
  if (!Number.isInteger(nodeMajor) || nodeMajor < 24) {
    fail(`Node.js 24+ is required; found ${nodeVersion}`);
  }

  const rootPackage = readJson(root, "package.json");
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

  if (!/\bturbo\s+run\s+test\b/.test(rootPackage.scripts.test)) {
    fail("PACKAGE_TEST_GATE_REQUIRED: root test must run turbo package tests");
  }

  for (const [name, command] of Object.entries(rootPackage.scripts ?? {})) {
    if (/reset/i.test(name) || /\bsupabase\s+db\s+reset\b/i.test(command)) {
      fail(`FORBIDDEN_RESET_SCRIPT: ${name}`);
    }
    if (/--filter=(?!["'])\S*\*/.test(command)) {
      fail(`UNQUOTED_TURBO_FILTER: ${name}`);
    }
  }

  for (const workspacePackagePath of workspacePackages) {
    const workspacePackage = readJson(root, workspacePackagePath);
    if (workspacePackage.private !== true) {
      fail(`${workspacePackagePath} must set private to true`);
    }
  }

  if (!existsSync(resolve(root, "pnpm-lock.yaml"))) {
    fail("missing pnpm-lock.yaml");
  }

  verifyDependencyBuildApprovals(readText(root, "pnpm-workspace.yaml"));

  verifyDataApiSchemas(readText(root, "supabase/config.toml"));
}

function isMainModule() {
  return (
    Boolean(process.argv[1]) &&
    import.meta.url === pathToFileURL(process.argv[1]).href
  );
}

if (isMainModule()) {
  verifyWorkspace();
  console.log("Workspace verification passed.");
}

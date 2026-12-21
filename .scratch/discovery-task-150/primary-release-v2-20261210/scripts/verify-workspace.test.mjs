import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

async function loadSubject() {
  try {
    return await import("./verify-workspace.mjs");
  } catch (error) {
    assert.fail(`workspace verifier is not importable: ${error.message}`);
  }
}

async function makeWorkspace(overrides = {}) {
  const root = await mkdtemp(join(tmpdir(), "signflow-workspace-"));
  const scripts = {
    lint: "lint",
    "format:check": "format",
    typecheck: "typecheck",
    test: "node --test && turbo run test",
    build: "build",
    "db:validate": "validate",
    "test:e2e": "e2e",
    ...overrides,
  };
  const rootPackage = {
    private: true,
    packageManager: "pnpm@11.19.0",
    scripts,
  };
  const packages = [
    "apps/web",
    "apps/ingest-worker",
    "packages/opportunity-core",
    "packages/source-connectors",
    "packages/vertical-signage",
    "packages/test-fixtures",
  ];

  await writeFile(join(root, "package.json"), JSON.stringify(rootPackage));
  await writeFile(join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  await writeFile(
    join(root, "pnpm-workspace.yaml"),
    "packages:\n  - apps/*\n  - packages/*\nallowBuilds:\n  core-js: false\n  esbuild: true\n  sharp: true\n  unrs-resolver: true\n",
  );
  await mkdir(join(root, "supabase"), { recursive: true });
  await writeFile(
    join(root, "supabase/config.toml"),
    `[api]\nschemas = ["app"]\nextra_search_path = ["app", "extensions"]\n`,
  );
  for (const directory of packages) {
    await mkdir(join(root, directory), { recursive: true });
    await writeFile(
      join(root, directory, "package.json"),
      JSON.stringify({ name: directory, private: true }),
    );
  }
  return root;
}

test("accepts a workspace with the seven cloud-safe root commands", async () => {
  const { verifyWorkspace } = await loadSubject();
  const root = await makeWorkspace();

  assert.doesNotThrow(() => verifyWorkspace({ root, nodeVersion: "24.5.0" }));
});

test("rejects reset commands even when all required commands exist", async () => {
  const { verifyWorkspace } = await loadSubject();
  const root = await makeWorkspace({ "db:reset": "supabase db reset" });

  assert.throws(
    () => verifyWorkspace({ root, nodeVersion: "24.5.0" }),
    /FORBIDDEN_RESET_SCRIPT/,
  );
});

test("rejects a root test gate that omits workspace package tests", async () => {
  const { verifyWorkspace } = await loadSubject();
  const root = await makeWorkspace({ test: "node --test" });

  assert.throws(
    () => verifyWorkspace({ root, nodeVersion: "24.5.0" }),
    /PACKAGE_TEST_GATE_REQUIRED/,
  );
});

test("rejects unquoted wildcard filters that zsh expands before Turbo", async () => {
  const { verifyWorkspace } = await loadSubject();
  const root = await makeWorkspace({
    lint: "turbo run lint --filter=./apps/*",
  });

  assert.throws(
    () => verifyWorkspace({ root, nodeVersion: "24.5.0" }),
    /UNQUOTED_TURBO_FILTER/,
  );
});

test("rejects private or Supabase-managed schemas exposed through the Data API", async () => {
  const { verifyWorkspace } = await loadSubject();
  const root = await makeWorkspace();
  await writeFile(
    join(root, "supabase/config.toml"),
    `[api]\nschemas = ["app", "private"]\nextra_search_path = ["app", "extensions"]\n`,
  );

  assert.throws(
    () => verifyWorkspace({ root, nodeVersion: "24.5.0" }),
    /FORBIDDEN_DATA_API_SCHEMA: private/,
  );
});

test("rejects unresolved dependency build approvals before CI installation", async () => {
  const { verifyWorkspace } = await loadSubject();
  const root = await makeWorkspace();
  await writeFile(
    join(root, "pnpm-workspace.yaml"),
    "packages:\n  - apps/*\nallowBuilds:\n  core-js: set this to true or false\n  sharp: true\n",
  );

  assert.throws(
    () => verifyWorkspace({ root, nodeVersion: "24.5.0" }),
    /DEPENDENCY_BUILD_APPROVAL: pnpm-workspace.yaml:4.*core-js.*true or false/,
  );
});

test("rejects string booleans while preserving explicit build denials", async () => {
  const { verifyWorkspace } = await loadSubject();
  const root = await makeWorkspace();
  await writeFile(
    join(root, "pnpm-workspace.yaml"),
    'packages:\n  - apps/*\nallowBuilds:\n  core-js: "false"\n',
  );

  assert.throws(
    () => verifyWorkspace({ root, nodeVersion: "24.5.0" }),
    /DEPENDENCY_BUILD_APPROVAL/,
  );
});

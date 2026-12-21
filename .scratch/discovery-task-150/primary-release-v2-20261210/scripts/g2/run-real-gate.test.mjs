import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";

const testDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(testDirectory, "../..");
const runner = join(testDirectory, "run-real-gate.sh");

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "signflow-g2-runner-"));
  const binaryDirectory = join(directory, "bin");
  const marker = join(directory, "invocation.txt");
  const mapFile = join(directory, "authorized-floor-plan.png");
  spawnSync("mkdir", ["-p", binaryDirectory], { stdio: "ignore" });
  writeFileSync(mapFile, "real-authorized-image-fixture");
  const fakePnpm = join(binaryDirectory, "pnpm");
  writeFileSync(
    fakePnpm,
    `#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" > "$G2_TEST_MARKER"
printf 'RUN_G2_REAL=%s\n' "$RUN_G2_REAL" >> "$G2_TEST_MARKER"
printf 'ALPHA_PRESENT=%s\n' "$([[ -n "$G2_ALPHA_SESSION_COOKIE" ]] && printf yes || printf no)" >> "$G2_TEST_MARKER"
`,
  );
  chmodSync(fakePnpm, 0o700);

  const environment = {
    PATH: `${binaryDirectory}:${process.env.PATH}`,
    G2_TEST_MARKER: marker,
    G2_REAL_GATE_CONFIRMATION: "I_AM_THE_PRODUCT_OWNER",
    G2_ALPHA_SESSION_COOKIE: "alpha-secret-cookie",
    G2_BETA_SESSION_COOKIE: "beta-secret-cookie",
    G2_CONFIRMED_CONVERSION_PAYLOAD:
      '{"origin":"OPPORTUNITY_CONVERSION","client":{"name":"Real Alpha Client"}}',
    G2_CONVERSION_IDEMPOTENCY_KEY: "conversion-real-key",
    G2_RELATED_OPPORTUNITY_ID: "real-opportunity-id",
    G2_PROJECT_VERSION: "1",
    G2_MANUAL_CREATE_PAYLOAD:
      '{"origin":"MANUAL","client":{"name":"Real Manual Client"}}',
    G2_MANUAL_IDEMPOTENCY_KEY: "manual-real-key",
    G2_WORKFLOW_PROJECT_ID: "real-workflow-project-id",
    G2_WORKFLOW_PROJECT_VERSION: "1",
    G2_WORKFLOW_IDEMPOTENCY_PREFIX: "workflow-real-key",
    G2_SURVEY_MEASUREMENT_REFERENCE: "verified field measurement",
    G2_SURVEY_CONDITIONS: "verified site conditions",
    G2_CONCEPT_NAME: "approved real concept",
    G2_PROPOSAL_PRICE_CENTS: "125000",
    G2_MAP_ASSET_FILE: mapFile,
    G2_MAP_ASSET_MIME: "image/png",
    G2_MAP_ASSET_CREATE_PAYLOAD:
      '{"origin":"MANUAL","maps":[{"type":"FLOOR_PLAN"}]}',
    G2_MAP_ASSET_IDEMPOTENCY_KEY: "map-real-key",
    E2E_BASE_URL: "http://127.0.0.1:3018",
    PLAYWRIGHT_EXECUTABLE_PATH: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  };

  return { environment, marker };
}

test("runs the existing real G2 Playwright gate without printing sensitive inputs", () => {
  const { environment, marker } = fixture();
  const result = spawnSync("bash", [runner], {
    cwd: repositoryRoot,
    encoding: "utf8",
    env: environment,
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /G2 real behavior gate finished/);
  assert.doesNotMatch(
    `${result.stdout}\n${result.stderr}`,
    /alpha-secret-cookie|beta-secret-cookie|Real Alpha Client|Real Manual Client/,
  );
  assert.equal(
    readFileSync(marker, "utf8"),
    "exec playwright test tests/e2e/g2-project-workflows.spec.ts --grep G2-CLOUD --workers=1\n" +
      "RUN_G2_REAL=I_AM_THE_PRODUCT_OWNER\n" +
      "ALPHA_PRESENT=yes\n",
  );
});

test("rejects an unsupported map MIME before invoking Playwright", () => {
  const { environment, marker } = fixture();
  environment.G2_MAP_ASSET_MIME = "application/pdf";
  const result = spawnSync("bash", [runner], {
    cwd: repositoryRoot,
    encoding: "utf8",
    env: environment,
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /G2_MAP_ASSET_MIME must be image\/png, image\/jpeg, or image\/webp/);
  assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /alpha-secret-cookie/);
  assert.throws(() => readFileSync(marker, "utf8"), /ENOENT/);
});

test("fails closed in a non-interactive shell when a required value is missing", () => {
  const { environment } = fixture();
  delete environment.G2_BETA_SESSION_COOKIE;
  const result = spawnSync("bash", [runner], {
    cwd: repositoryRoot,
    encoding: "utf8",
    env: environment,
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /G2_BETA_SESSION_COOKIE is required/);
  assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /alpha-secret-cookie/);
});

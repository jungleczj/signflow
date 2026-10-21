import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const rootPackage = JSON.parse(
  await readFile(new URL("../../package.json", import.meta.url), "utf8"),
);
const webPackage = JSON.parse(
  await readFile(
    new URL("../../apps/web/package.json", import.meta.url),
    "utf8",
  ),
);

test("root exposes short manual G1 cloud gate commands", () => {
  assert.equal(
    rootPackage.scripts["g1:cloud:read"],
    "pnpm --dir apps/web g1:cloud:read",
  );
  assert.equal(
    rootPackage.scripts["g1:cloud:isolation"],
    "pnpm --dir apps/web g1:cloud:isolation",
  );
  assert.equal(
    rootPackage.scripts["g1:review:public"],
    "node scripts/g1/public-qualification-review.mjs",
  );
  assert.equal(
    rootPackage.scripts["g1:review:verify"],
    "node scripts/g1/verify-public-qualification-review.mjs",
  );
  assert.equal(
    rootPackage.scripts["g1:evidence:links"],
    "node scripts/g1/verify-readable-evidence-links.mjs",
  );
});

test("manual G1 commands are explicitly gated and cannot run sync or admin paths", () => {
  assert.equal(
    webPackage.scripts["g1:cloud:read"],
    "RUN_G1_REAL=1 G1_REAL_PERF_ITERATIONS=100 vitest run src/lib/sources/live-source-pipeline.cloud.test.ts --reporter=verbose",
  );
  assert.equal(
    webPackage.scripts["g1:cloud:isolation"],
    "RUN_G1_MANUAL_CLOUD_ISOLATION=I_AM_THE_PRODUCT_OWNER vitest run src/lib/sources/manual-cloud-isolation-gate.cloud.test.ts --reporter=verbose",
  );

  const commands = [
    webPackage.scripts["g1:cloud:read"],
    webPackage.scripts["g1:cloud:isolation"],
  ].join("\n");
  assert.doesNotMatch(
    commands,
    /service[_-]?role|admin|db push|reset|sync-sources|sync-http/i,
  );
});

import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { repairMissingDevCss } from "./dev-next-css-integrity.mjs";

test("repairs a dev build whose manifest names a missing login stylesheet", (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "signflow-dev-css-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const buildDir = path.join(root, ".next-dev");
  mkdirSync(buildDir);
  writeFileSync(
    path.join(buildDir, "app-build-manifest.json"),
    JSON.stringify({
      pages: { "/login/page": ["static/css/app/login/page.css"] },
    }),
  );

  const missing = repairMissingDevCss(root, () => {});
  assert.deepEqual(missing, ["static/css/app/login/page.css"]);
  assert.equal(existsSync(buildDir), false);
});

test("preserves a complete dev build", (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "signflow-dev-css-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const buildDir = path.join(root, ".next-dev");
  const cssPath = path.join(buildDir, "static/css/app/login/page.css");
  mkdirSync(path.dirname(cssPath), { recursive: true });
  writeFileSync(cssPath, ".login { display: block; }");
  writeFileSync(
    path.join(buildDir, "app-build-manifest.json"),
    JSON.stringify({
      pages: { "/login/page": ["static/css/app/login/page.css"] },
    }),
  );

  assert.deepEqual(
    repairMissingDevCss(root, () => {}),
    [],
  );
  assert.equal(existsSync(cssPath), true);
});

import { execFileSync } from "node:child_process";
import { test } from "playwright/test";

test("workspace contract is valid before E2E scenarios run", () => {
  execFileSync(process.execPath, ["scripts/verify-workspace.mjs"], {
    cwd: process.cwd(),
    stdio: "pipe",
  });
});

#!/usr/bin/env node
// Read-only real Project 11 asset inspection. No page POST or Gemini call.
import { createHash } from "node:crypto";
import { access, chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";

if (process.argv.length !== 2) throw new Error("No arguments; this script is read-only");
const here = path.dirname(fileURLToPath(import.meta.url));
const outputDir = path.join(here, "runs", "real-oblique-inventory");
const base = new URL(process.env.MOCKUP_REAL_BASE_URL ?? "http://localhost:3019");
if (base.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(base.hostname) || base.pathname !== "/" || base.search || base.hash) throw new Error("LOCAL_ORIGIN_REQUIRED");
const chromeRoot = path.join(os.homedir(), "Library/Application Support/Google/Chrome");
const tempRoot = await mkdtemp("/private/tmp/signflow-oblique-readonly-");
await chmod(tempRoot, 0o700);
const tempProfileRoot = path.join(tempRoot, "chrome-profile");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const assert = (ok, code) => { if (!ok) throw new Error(code); };
let context;
try {
  const localState = await readFile(path.join(chromeRoot, "Local State"));
  const name = JSON.parse(localState).profile?.last_used;
  assert(typeof name === "string" && /^(Default|Profile [1-9]\d*)$/.test(name), "CHROME_PROFILE_UNAVAILABLE");
  const target = path.join(tempProfileRoot, name);
  await mkdir(target, { recursive: true, mode: 0o700 });
  await writeFile(path.join(tempProfileRoot, "Local State"), localState, { mode: 0o600 });
  for (const [folder, file] of [["", "Cookies"], ["", "Cookies-journal"], ["", "Preferences"], ["", "Secure Preferences"], ["Network", "Cookies"], ["Network", "Cookies-journal"]]) {
    const sourcePath = path.join(chromeRoot, name, folder, file);
    const targetPath = path.join(target, folder, file);
    try { await access(sourcePath); } catch { continue; }
    await mkdir(path.dirname(targetPath), { recursive: true, mode: 0o700 });
    await copyFile(sourcePath, targetPath);
  }
  context = await chromium.launchPersistentContext(tempProfileRoot, {
    channel: "chrome", headless: true,
    ignoreDefaultArgs: ["--use-mock-keychain", "--password-store=basic"],
    args: [`--profile-directory=${name}`, "--password-store=keychain", "--disable-extensions", "--disable-sync", "--disable-background-networking"],
  });
  const response = await context.request.get(new URL("/api/projects/11/mockup", base).toString(), { timeout: 45_000 });
  assert(response.ok(), `WORKSPACE_HTTP_${response.status()}`);
  const body = await response.json();
  const sign = body?.workspace?.signs?.find((entry) => String(entry.id) === "40");
  assert(sign?.name === "Sign 6", "SIGN6_NOT_FOUND");
  const photo = sign.photos?.find((entry) => String(entry.id) === "21");
  assert(photo && String(photo.activeCleanupVersionId) === "13", "PHOTO21_ACTIVE_CLEANUP_CHANGED");
  const cleanup = sign.cleanups?.find((entry) => String(entry.id) === "13");
  const hash = String(cleanup?.clean_plate_hash ?? "").replace(/^sha256:/, "");
  assert(/^[0-9a-f]{64}$/.test(hash), "CLEANUP13_IMAGE_MISSING");
  const asset = await context.request.get(new URL(`/api/projects/11/assets/${hash}?download=1`, base).toString(), { timeout: 120_000 });
  assert(asset.ok(), `ASSET_HTTP_${asset.status()}`);
  const bytes = Buffer.from(await asset.body());
  assert(sha(bytes) === hash, "ASSET_HASH_MISMATCH");
  const metadata = await sharp(bytes).metadata();
  assert(metadata.width && metadata.height, "IMAGE_INVALID");
  const ext = metadata.format === "jpeg" ? "jpg" : metadata.format;
  const filename = `sign6-photo21-cleanup13.${ext}`;
  const manifest = {
    source: "AUTHENTICATED_PROJECT11_WORKSPACE",
    signId: "40", photoVersionId: "21", activeCleanupVersionId: "13",
    cleanPlate: { filename, sha256: hash, width: metadata.width, height: metadata.height, format: metadata.format },
    paidCallMade: false, cloudWriteMade: false,
  };
  await mkdir(outputDir, { recursive: true, mode: 0o700 });
  await writeFile(path.join(outputDir, filename), bytes, { mode: 0o600 });
  await writeFile(path.join(outputDir, "sign6-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  console.log(JSON.stringify(manifest));
} finally {
  await context?.close().catch(() => {});
  await rm(tempRoot, { recursive: true, force: true });
}

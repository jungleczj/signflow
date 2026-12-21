#!/usr/bin/env node
// Read-only Project 11 inventory: GET workspace and saved Cleanup assets only.
import { createHash } from "node:crypto";
import { access, chmod, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "runs", "real-oblique-inventory");
const base = new URL(process.env.MOCKUP_REAL_BASE_URL ?? "http://localhost:3019");
if (base.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(base.hostname) || base.pathname !== "/" || base.search || base.hash) throw new Error("LOCAL_ORIGIN_REQUIRED");
const chromeRoot = path.join(os.homedir(), "Library/Application Support/Google/Chrome");
const temp = await mkdtemp("/private/tmp/signflow-oblique-inventory-");
await chmod(temp, 0o700);
const hash = (b) => createHash("sha256").update(b).digest("hex");
let context;
try {
  const state = await readFile(path.join(chromeRoot, "Local State"));
  const profile = JSON.parse(state).profile?.last_used;
  if (typeof profile !== "string" || !/^(Default|Profile [1-9]\d*)$/.test(profile)) throw new Error("CHROME_PROFILE_UNAVAILABLE");
  const target = path.join(temp, profile), source = path.join(chromeRoot, profile);
  await mkdir(target, { recursive: true, mode: 0o700 });
  await writeFile(path.join(temp, "Local State"), state, { mode: 0o600 });
  for (const [folder, file] of [["", "Cookies"], ["", "Cookies-journal"], ["", "Preferences"], ["", "Secure Preferences"], ["Network", "Cookies"], ["Network", "Cookies-journal"]]) {
    const from = path.join(source, folder, file), to = path.join(target, folder, file);
    try { await access(from); } catch { continue; }
    await mkdir(path.dirname(to), { recursive: true, mode: 0o700 }); await copyFile(from, to);
  }
  context = await chromium.launchPersistentContext(temp, { channel: "chrome", headless: true, ignoreDefaultArgs: ["--use-mock-keychain", "--password-store=basic"], args: [`--profile-directory=${profile}`, "--password-store=keychain", "--disable-extensions", "--disable-sync", "--disable-background-networking"] });
  const response = await context.request.get(new URL("/api/projects/11/mockup", base).toString(), { timeout: 45000 });
  if (!response.ok()) throw new Error(`WORKSPACE_HTTP_${response.status()}`);
  const body = await response.json();
  const signs = body?.workspace?.signs;
  if (!Array.isArray(signs)) throw new Error("WORKSPACE_SHAPE_INVALID");
  await mkdir(out, { recursive: true, mode: 0o700 });
  const rows = [];
  const photoInventory = [];
  for (const sign of signs) {
    const cleanups = Array.isArray(sign.cleanups) ? sign.cleanups : [];
    for (const photo of (Array.isArray(sign.photos) ? sign.photos : [])) {
      photoInventory.push({
        signId: String(sign.id),
        signName: sign.name,
        photoId: String(photo.id),
        originalPhotoWidth: photo.width_pixels ?? null,
        originalPhotoHeight: photo.height_pixels ?? null,
        activeCleanupVersionId: photo.activeCleanupVersionId ?? null,
        savedCleanupVersions: cleanups.filter((c) => c.status === "SUCCEEDED" && c.clean_plate_hash).map((c) => String(c.id)),
      });
      const cleanup = cleanups.find((c) => String(c.id) === String(photo.activeCleanupVersionId) && c.status === "SUCCEEDED" && c.clean_plate_hash);
      if (!cleanup) continue;
      const digest = String(cleanup.clean_plate_hash).replace(/^sha256:/, "");
      if (!/^[a-f0-9]{64}$/.test(digest)) continue;
      const asset = await context.request.get(new URL(`/api/projects/11/assets/${digest}?download=1`, base).toString(), { timeout: 120000 });
      if (!asset.ok()) { rows.push({ signId: String(sign.id), signName: sign.name, photoId: String(photo.id), cleanupId: String(cleanup.id), error: `ASSET_HTTP_${asset.status()}` }); continue; }
      const bytes = Buffer.from(await asset.body());
      if (hash(bytes) !== digest) throw new Error("ASSET_HASH_MISMATCH");
      const meta = await sharp(bytes).metadata();
      const filename = `sign-${sign.id}-photo-${photo.id}-cleanup-${cleanup.id}.png`;
      await writeFile(path.join(out, filename), bytes, { mode: 0o600 });
      const thumb = await sharp(bytes).resize({ width: 320, height: 240, fit: "contain", background: "#20242b" }).png().toBuffer();
      const label = Buffer.from(`<svg width="320" height="34"><rect width="100%" height="100%" fill="#fff"/><text x="8" y="23" font-family="Arial" font-size="16" fill="#111">${sign.name} · photo ${photo.id} · ${meta.width}×${meta.height}</text></svg>`);
      const card = await sharp({ create: { width: 320, height: 274, channels: 4, background: "#fff" } }).composite([{ input: thumb, top: 34, left: 0 }, { input: label, top: 0, left: 0 }]).png().toBuffer();
      rows.push({ signId: String(sign.id), signName: sign.name, photoId: String(photo.id), cleanupId: String(cleanup.id), width: meta.width, height: meta.height, format: meta.format, hash: digest, filename, card });
    }
  }
  const eligible = rows.filter((r) => r.card);
  const cards = eligible.map((r) => ({ input: r.card, left: 320 * (eligible.indexOf(r) % 3), top: 274 * Math.floor(eligible.indexOf(r) / 3) }));
  const sheet = eligible.length ? await sharp({ create: { width: Math.max(1, Math.min(3, eligible.length)) * 320, height: Math.ceil(eligible.length / 3) * 274, channels: 4, background: "#ddd" } }).composite(cards).png().toBuffer() : null;
  if (sheet) await writeFile(path.join(out, "contact-sheet.png"), sheet, { mode: 0o600 });
  const report = rows.map(({ card, ...row }) => row);
  await writeFile(path.join(out, "inventory.json"), `${JSON.stringify({ source: "authenticated Project 11 mockup workspace GET + saved cleanup asset GET", paidCallMade: false, cloudWriteMade: false, photos: photoInventory, cleanPlates: report }, null, 2)}\n`, { mode: 0o600 });
  console.log(JSON.stringify({ photos: photoInventory, cleanPlates: report }));
} finally { await context?.close().catch(() => {}); await rm(temp, { recursive: true, force: true }); }

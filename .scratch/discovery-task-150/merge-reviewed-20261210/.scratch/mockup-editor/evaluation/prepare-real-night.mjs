#!/usr/bin/env node
// Read-only, authenticated preparation of a real Project 11 mockup input.
// Copies Chrome cookies to an ephemeral profile, fetches exact project assets,
// validates content hashes, and removes all copied credentials on exit.
import { createHash } from "node:crypto";
import { access, chmod, copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "../../../apps/web/node_modules/sharp/lib/index.js";
import { buildMockupPrompt } from "../../../packages/vertical-signage/src/mockup-prompt.ts";
import { DEFAULT_MOCKUP_COMPOSITION_PREFERENCES } from "../../../apps/web/app/projects/[projectId]/mockup-composition-preferences.ts";

const chromeRoot = path.join(os.homedir(), "Library/Application Support/Google/Chrome");
const tempRoot = await mkdtemp("/private/tmp/signflow-real-night-");
const tempProfileRoot = path.join(tempRoot, "chrome-profile");
const baseUrl = process.env.MOCKUP_REAL_BASE_URL ?? "http://localhost:3019";
const projectId = "11";
const targetSignId = process.env.MOCKUP_REAL_SIGN_ID ?? "38";
const outDir = path.resolve(".scratch/mockup-editor/evaluation/runs/real-sign4-night");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const assert = (condition, code) => { if (!condition) throw new Error(code); };

async function copyWhenPresent(source, destination) {
  try { await access(source); } catch { return; }
  await copyFile(source, destination);
}

async function prepareProfile() {
  const state = JSON.parse(await readFile(path.join(chromeRoot, "Local State"), "utf8"));
  const name = state?.profile?.last_used;
  assert(typeof name === "string" && /^[A-Za-z0-9 _-]+$/.test(name), "CHROME_PROFILE_INVALID");
  const source = path.join(chromeRoot, name);
  const target = path.join(tempProfileRoot, name);
  await mkdir(target, { recursive: true, mode: 0o700 });
  await copyFile(path.join(chromeRoot, "Local State"), path.join(tempProfileRoot, "Local State"));
  for (const file of ["Cookies", "Cookies-journal", "Preferences", "Secure Preferences"]) {
    await copyWhenPresent(path.join(source, file), path.join(target, file));
  }
  for (const file of ["Cookies", "Cookies-journal"]) {
    await copyWhenPresent(path.join(source, "Network", file), path.join(target, "Network", file));
  }
  await cp(path.join(source, "Local Storage"), path.join(target, "Local Storage"), { recursive: true });
  await chmod(tempProfileRoot, 0o700);
  return name;
}

async function authorizedAsset(context, hash) {
  assert(/^[0-9a-f]{64}$/.test(hash), "ASSET_HASH_INVALID");
  const response = await context.request.get(`${baseUrl}/api/projects/${projectId}/assets/${hash}`, { timeout: 60_000 });
  assert(response.ok(), `ASSET_HTTP_${response.status()}`);
  const bytes = await response.body();
  assert(sha(bytes) === hash, "ASSET_HASH_MISMATCH");
  return bytes;
}

try {
  const profileName = await prepareProfile();
  const context = await chromium.launchPersistentContext(tempProfileRoot, {
    channel: "chrome", headless: true,
    ignoreDefaultArgs: ["--use-mock-keychain", "--password-store=basic"],
    args: [`--profile-directory=${profileName}`, "--password-store=keychain", "--disable-extensions"],
  });
  try {
    const page = await context.newPage();
    const response = await page.goto(`${baseUrl}/api/projects/${projectId}/mockup`, { waitUntil: "domcontentloaded", timeout: 45_000 });
    assert(response.ok(), `WORKSPACE_HTTP_${response.status()}`);
    const body = await response.json();
    const signs = body?.workspace?.signs;
    assert(Array.isArray(signs), "WORKSPACE_SHAPE_INVALID");
    const sign = signs.find((item) => String(item?.id) === targetSignId);
    assert(sign, "TARGET_SIGN_NOT_FOUND");
    const photos = Array.isArray(sign.photos) ? sign.photos : [];
    const cleanups = Array.isArray(sign.cleanups) ? sign.cleanups : [];
    const artworks = Array.isArray(sign.artworks) ? sign.artworks : [];
    const selectedPhoto = photos.find((item) => String(item?.id) === "19") ?? photos[0];
    assert(selectedPhoto, "PHOTO_NOT_FOUND");
    const activeCleanupId = sign.activeCleanupVersionId ?? selectedPhoto.activeCleanupVersionId;
    const cleanup = cleanups.find((item) => String(item?.id) === String(activeCleanupId));
    assert(cleanup?.clean_plate_hash, "ACTIVE_CLEANUP_NOT_FOUND");
    const cleanHash = String(cleanup.clean_plate_hash).replace(/^sha256:/, "");
    const cleanPlate = await authorizedAsset(context, cleanHash);
    const cleanMeta = await sharp(cleanPlate).metadata();
    assert(cleanMeta.width && cleanMeta.height, "CLEAN_PLATE_INVALID");
    const saved = await page.evaluate(({ projectId, photoId }) => ({
      artworkIds: localStorage.getItem(`signflow:mockup-artworks:${projectId}`),
      composition: localStorage.getItem(`signflow:mockup-composition:${projectId}`),
      placement: localStorage.getItem(`signflow:mockup-artwork-placement:${projectId}:${photoId}`),
    }), { projectId, photoId: String(selectedPhoto.id) });
    assert(saved.artworkIds, "ARTWORK_SELECTION_NOT_FOUND");
    const artworkIds = JSON.parse(saved.artworkIds);
    assert(Array.isArray(artworkIds) && artworkIds.length === 1, "SELECTED_ARTWORK_COUNT_INVALID");
    const selectedArtwork = signs.flatMap((item) => Array.isArray(item.artworks) ? item.artworks : [])
      .find((item) => String(item.id) === String(artworkIds[0]));
    assert(selectedArtwork, "SELECTED_ARTWORK_NOT_FOUND");
    const artHash = String(selectedArtwork.content_hash ?? "").replace(/^sha256:/, "");
    const artBytes = await authorizedAsset(context, artHash);
    const artMeta = await sharp(artBytes).metadata();
    assert(artMeta.width && artMeta.height, "SELECTED_ARTWORK_INVALID");
    const storedComposition = saved.composition ? JSON.parse(saved.composition) : {};
    assert(storedComposition && typeof storedComposition === "object" && !Array.isArray(storedComposition), "COMPOSITION_INVALID");
    const composition = { ...DEFAULT_MOCKUP_COMPOSITION_PREFERENCES, ...storedComposition };
    const savedPlacementMap = saved.placement ? JSON.parse(saved.placement) : {};
    assert(savedPlacementMap && typeof savedPlacementMap === "object" && !Array.isArray(savedPlacementMap), "PLACEMENT_MAP_INVALID");
    const selectedPlacement = savedPlacementMap[String(selectedArtwork.id)];
    const placementSource = selectedPlacement ? "saved Chrome localStorage" : "product default";
    const placement = {
      centerX: selectedPlacement?.x ?? 0.5,
      centerY: selectedPlacement?.y ?? 0.35,
      widthRatio: selectedPlacement?.width ?? 0.62,
      rotationDegrees: 0,
    };
    for (const number of [placement.centerX, placement.centerY, placement.widthRatio]) assert(typeof number === "number" && Number.isFinite(number), "PLACEMENT_INVALID");
    assert(placement.centerX >= 0 && placement.centerX <= 1 && placement.centerY >= 0 && placement.centerY <= 1 && placement.widthRatio >= 0.01 && placement.widthRatio <= 0.9, "PLACEMENT_OUT_OF_RANGE");
    const targetWidth = Math.round(cleanMeta.width * placement.widthRatio);
    const resizedArt = await sharp(artBytes).resize({ width: targetWidth, withoutEnlargement: false }).png().toBuffer();
    const resizedMeta = await sharp(resizedArt).metadata();
    const left = Math.round(cleanMeta.width * placement.centerX - resizedMeta.width / 2);
    const top = Math.round(cleanMeta.height * placement.centerY - resizedMeta.height / 2);
    assert(left >= 0 && top >= 0 && left + resizedMeta.width <= cleanMeta.width && top + resizedMeta.height <= cleanMeta.height, "PLACEMENT_OUTSIDE_PHOTO");
    const placementReference = await sharp(cleanPlate).composite([{ input: resizedArt, left, top }]).png().toBuffer();
    const color = (source, srgb) => source === "ARTWORK" ? { source: "ARTWORK" } : { source: "CUSTOM", srgb: String(srgb).toUpperCase() };
    const illuminated = composition.ledEnabled && composition.lighting !== "Non-illuminated";
    const spec = {
      signType: composition.signType,
      fabrication: "Fabricate only the selected sign construction",
      material: composition.material,
      mounting: composition.mount,
      lighting: illuminated ? composition.lighting : "Non-illuminated",
      face: { enabled: composition.faceEnabled === true, color: color(composition.faceSource, composition.faceColor) },
      return: { enabled: composition.returnEnabled === true, color: color(composition.returnSource, composition.returnColor) },
      led: { enabled: illuminated, color: color(composition.ledSource, composition.ledColor) },
      backer: { enabled: false },
    };
    const prompt = buildMockupPrompt(spec, placement, "NIGHT").text;
    const imagePart = (bytes, mimeType) => ({ inlineData: { mimeType, data: bytes.toString("base64") } });
    const requestBody = JSON.stringify({ contents: [{ role: "user", parts: [
      { text: prompt }, { text: "CLEAN_PLATE image:" }, imagePart(cleanPlate, "image/png"),
      { text: "ARTWORK image:" }, imagePart(artBytes, selectedArtwork.mime_type),
      { text: "PLACEMENT_REFERENCE image:" }, imagePart(placementReference, "image/png"),
    ] }], generationConfig: { responseModalities: ["IMAGE"] } });
    await mkdir(outDir, { recursive: true, mode: 0o700 });
    const cleanExt = cleanMeta.format === "jpeg" ? "jpg" : cleanMeta.format;
    const cleanPath = path.join(outDir, `clean-plate.${cleanExt}`);
    await writeFile(cleanPath, cleanPlate, { mode: 0o600 });
    await Promise.all([
      writeFile(path.join(outDir, "artwork.png"), artBytes, { mode: 0o600 }),
      writeFile(path.join(outDir, "placement-reference.png"), placementReference, { mode: 0o600 }),
      writeFile(path.join(outDir, "prompt.txt"), prompt, { mode: 0o600 }),
      writeFile(path.join(outDir, "request.json"), requestBody, { mode: 0o600 }),
    ]);
    const artworkInventory = [];
    for (const item of artworks) {
      const hash = String(item?.content_hash ?? "").replace(/^sha256:/, "");
      if (!/^[0-9a-f]{64}$/.test(hash)) continue;
      artworkInventory.push({ id: String(item.id), hash, mimeType: item.mime_type, width: item.width_pixels, height: item.height_pixels });
    }
    const manifest = {
      source: "AUTHENTICATED_PROJECT_WORKSPACE",
      baseUrlOrigin: new URL(baseUrl).origin,
      projectId, signId: String(sign.id), signName: sign.name,
      photoVersionId: String(selectedPhoto.id),
      activeCleanupVersionId: String(activeCleanupId),
      cleanPlate: { hash: cleanHash, width: cleanMeta.width, height: cleanMeta.height, format: cleanMeta.format, path: cleanPath },
      artwork: { id: String(selectedArtwork.id), hash: artHash, mimeType: selectedArtwork.mime_type, path: path.join(outDir, "artwork.png") },
      composition,
      spec,
      placement,
      placementSource,
      mode: "NIGHT",
      placementReferenceSha256: sha(placementReference),
      promptSha256: sha(prompt),
      requestBodySha256: sha(requestBody),
      requestPath: path.join(outDir, "request.json"),
      artworkInventory,
      photoInventory: photos.map((item) => ({ id: String(item.id), hash: String(item.content_hash ?? "").replace(/^sha256:/, "") })),
      sourceStatus: "VERIFIED_REAL_PRODUCT_ASSET",
      paidCallMade: false,
      cloudWriteMade: false,
    };
    await writeFile(path.join(outDir, "source-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
    console.log(JSON.stringify(manifest, null, 2));
  } finally { await context.close(); }
} catch (error) {
  console.error(`REAL_NIGHT_PREPARATION_FAILED: ${error instanceof Error ? error.message : "UNKNOWN"}`);
  process.exitCode = 1;
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}

#!/usr/bin/env node
// Read-only Task 22 input capture. No POST, Gemini call, or cloud write.
// Inspect the live Chrome selected thumbnail before running this script:
// React does not persist the selected Sign/Photo in localStorage or the URL.
import { createHash } from "node:crypto";
import {
  access,
  chmod,
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { DEFAULT_MOCKUP_COMPOSITION_PREFERENCES } from "../../../apps/web/app/projects/[projectId]/mockup-composition-preferences.ts";
import { currentCleanupBackground } from "../../../apps/web/src/lib/projects/cleanup-background.ts";
import { mockupWorkspaceFromApi } from "../../../apps/web/src/lib/projects/mockup-read-model.ts";

const PROJECT_ID = "11";
const SIGN_ID = "39";
const baseUrl = new URL(
  process.env.MOCKUP_REAL_BASE_URL ?? "http://localhost:3019",
);
if (
  baseUrl.protocol !== "http:" ||
  !["localhost", "127.0.0.1"].includes(baseUrl.hostname) ||
  baseUrl.username ||
  baseUrl.password ||
  baseUrl.search ||
  baseUrl.hash ||
  baseUrl.pathname !== "/"
) {
  throw new Error("MOCKUP_REAL_BASE_URL must be a local HTTP origin");
}
if (process.argv.slice(2).some((arg) => arg !== "--sign5-selected")) {
  throw new Error(
    "Only --sign5-selected is supported; no Generate action exists",
  );
}
if (!process.argv.includes("--sign5-selected")) {
  throw new Error(
    "First verify live Chrome shows the Sign 5 thumbnail selected, then pass --sign5-selected",
  );
}

const chromeRoot = path.join(
  os.homedir(),
  "Library/Application Support/Google/Chrome",
);
const tempRoot = await mkdtemp(
  path.join("/private/tmp", "signflow-mockup-real-input-"),
);
await chmod(tempRoot, 0o700);
const tempProfileRoot = path.join(tempRoot, "chrome-profile");
let context;

async function copyWhenPresent(source, destination) {
  try {
    await access(source);
  } catch {
    return;
  }
  await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
  await copyFile(source, destination);
}

async function prepareEphemeralProfile() {
  const localStatePath = path.join(chromeRoot, "Local State");
  const localState = JSON.parse(await readFile(localStatePath, "utf8"));
  const profileName = localState?.profile?.last_used;
  if (
    typeof profileName !== "string" ||
    !/^(Default|Profile [1-9]\d*)$/.test(profileName)
  ) {
    throw new Error("Chrome active profile could not be identified safely");
  }
  const source = path.join(chromeRoot, profileName);
  const target = path.join(tempProfileRoot, profileName);
  await mkdir(target, { recursive: true, mode: 0o700 });
  await copyFile(localStatePath, path.join(tempProfileRoot, "Local State"));
  for (const file of [
    "Cookies",
    "Cookies-journal",
    "Preferences",
    "Secure Preferences",
  ]) {
    await copyWhenPresent(path.join(source, file), path.join(target, file));
  }
  for (const file of ["Cookies", "Cookies-journal"]) {
    await copyWhenPresent(
      path.join(source, "Network", file),
      path.join(target, "Network", file),
    );
  }
  await cp(
    path.join(source, "Local Storage"),
    path.join(target, "Local Storage"),
    {
      recursive: true,
    },
  );
  return profileName;
}

function parseStoredJson(value, name) {
  if (value === null)
    throw new Error(`${name} is absent from the copied Chrome profile`);
  try {
    return JSON.parse(value);
  } catch {
    throw new Error(`${name} is not valid JSON`);
  }
}

function record(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${name} has an invalid shape`);
  }
  return value;
}

function validPlacement(value) {
  const placement = record(value, "artwork placement");
  const { x, y, width } = placement;
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof width !== "number" ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(width) ||
    x < 0 ||
    x > 1 ||
    y < 0 ||
    y > 1 ||
    width < 0.01 ||
    width > 0.9
  ) {
    throw new Error(
      "artwork placement is outside the product's supported range",
    );
  }
  return { centerX: x, centerY: y, widthRatio: width, rotationDegrees: 0 };
}

async function downloadExactAsset(asset, label) {
  const route = new URL(
    `/api/projects/${PROJECT_ID}/assets/${asset.hash}?download=1`,
    baseUrl,
  );
  let response = await context.request.get(route.toString(), {
    timeout: 120_000,
  });
  // The raw download route intentionally rejects SVG; the authorized asset
  // redirect still serves the original SVG bytes for the worker's PNG conversion.
  if (response.status() === 415 && asset.contentType === "image/svg+xml") {
    route.search = "";
    response = await context.request.get(route.toString(), {
      timeout: 120_000,
    });
  }
  if (!response.ok()) {
    throw new Error(`${label} GET failed (HTTP ${response.status()})`);
  }
  const bytes = Buffer.from(await response.body());
  const actualHash = createHash("sha256").update(bytes).digest("hex");
  if (actualHash !== asset.hash) {
    throw new Error(`${label} content hash mismatch`);
  }
  return bytes;
}

try {
  const profileName = await prepareEphemeralProfile();
  context = await chromium.launchPersistentContext(tempProfileRoot, {
    channel: "chrome",
    headless: true,
    ignoreDefaultArgs: ["--use-mock-keychain", "--password-store=basic"],
    args: [
      `--profile-directory=${profileName}`,
      "--password-store=keychain",
      "--disable-extensions",
      "--disable-sync",
      "--disable-background-networking",
    ],
  });
  const page = await context.newPage();
  // Navigate only to the local JSON GET endpoint. The React editor is never
  // mounted in this cloned profile, so no UI state is changed or initialized.
  const response = await page.goto(
    new URL(`/api/projects/${PROJECT_ID}/mockup`, baseUrl).toString(),
    { waitUntil: "domcontentloaded", timeout: 45_000 },
  );
  if (!response?.ok()) {
    throw new Error(
      `Project workspace GET failed (HTTP ${response?.status() ?? 0})`,
    );
  }
  const body = await response.json();
  const workspace = mockupWorkspaceFromApi(body.workspace);
  const sign = workspace.signs.find((entry) => entry.id === SIGN_ID);
  if (!sign || sign.name !== "Sign 5") {
    throw new Error(
      "Project 11 Sign 5 was not found in the authenticated workspace",
    );
  }
  if (sign.photos.length !== 1) {
    throw new Error(
      "Sign 5 has multiple photos; live selected photo cannot be inferred safely",
    );
  }
  const photo = sign.photos[0];
  const cleanup = currentCleanupBackground({
    cleanupSessionId: photo.cleanupSessionId,
    activeCleanupVersionId: photo.activeCleanupVersionId,
    cleanups: sign.cleanups,
  });
  if (!cleanup?.cleanPlateHash || !cleanup.assetUrl) {
    throw new Error("Selected Sign 5 photo has no saved active Cleanup image");
  }
  const storage = await page.evaluate(
    ({ projectId, photoId }) => ({
      artworks: window.localStorage.getItem(
        `signflow:mockup-artworks:${projectId}`,
      ),
      composition: window.localStorage.getItem(
        `signflow:mockup-composition:${projectId}`,
      ),
      placement: window.localStorage.getItem(
        `signflow:mockup-artwork-placement:${projectId}:${photoId}`,
      ),
    }),
    { projectId: PROJECT_ID, photoId: photo.id },
  );
  const selectedIds = parseStoredJson(storage.artworks, "selected artwork IDs");
  if (
    !Array.isArray(selectedIds) ||
    selectedIds.length !== 1 ||
    typeof selectedIds[0] !== "string"
  ) {
    throw new Error("Exactly one selected artwork ID is required");
  }
  const artwork = workspace.signs
    .flatMap((entry) => entry.artworks)
    .find((entry) => entry.id === selectedIds[0]);
  if (!artwork) throw new Error("Selected artwork is absent from Project 11");
  const storedComposition = record(
    parseStoredJson(storage.composition, "Composition settings"),
    "Composition settings",
  );
  const composition = {
    ...DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
    ...storedComposition,
  };
  if (typeof composition.nightView !== "boolean") {
    throw new Error("Night View setting is invalid");
  }
  const savedPlacements = storage.placement
    ? record(
        parseStoredJson(storage.placement, "artwork placement map"),
        "artwork placement map",
      )
    : {};
  const placementWasSaved = Object.hasOwn(savedPlacements, artwork.id);
  const placement = validPlacement(
    placementWasSaved
      ? savedPlacements[artwork.id]
      : { x: 0.5, y: 0.35, width: 0.62 },
  );

  const [cleanBytes, artworkBytes] = await Promise.all([
    downloadExactAsset(
      { hash: cleanup.cleanPlateHash, contentType: "image/png" },
      "active Cleanup image",
    ),
    downloadExactAsset(artwork, "selected artwork"),
  ]);
  const outputDir = await mkdtemp(
    path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "runs/real-project11-sign5-",
    ),
  );
  await chmod(outputDir, 0o700);
  const artworkExtension =
    artwork.contentType === "image/svg+xml"
      ? "svg"
      : artwork.contentType === "image/jpeg"
        ? "jpg"
        : "png";
  const cleanExtension = "png";
  const manifest = {
    kind: "TASK22_REAL_PAGE_INPUT",
    preparedAtUtc: new Date().toISOString(),
    source: "authenticated Project 11 workspace + copied Chrome localStorage",
    selectionEvidence:
      "operator attested --sign5-selected after observing live Chrome AX; runner cannot inspect React selection",
    projectId: PROJECT_ID,
    signId: SIGN_ID,
    photoVersionId: photo.id,
    cleanupVersionId: cleanup.id,
    artworkVersionId: artwork.id,
    cleanPlate: {
      filename: `clean-plate.${cleanExtension}`,
      hash: cleanup.cleanPlateHash,
      bytes: cleanBytes.length,
    },
    artwork: {
      filename: `artwork.${artworkExtension}`,
      hash: artwork.hash,
      mimeType: artwork.contentType,
      bytes: artworkBytes.length,
    },
    composition,
    placement,
    placementSource: placementWasSaved
      ? "saved Chrome localStorage"
      : "product default",
    paidCallMade: false,
    cloudWriteMade: false,
  };
  await Promise.all([
    writeFile(path.join(outputDir, manifest.cleanPlate.filename), cleanBytes, {
      mode: 0o600,
    }),
    writeFile(path.join(outputDir, manifest.artwork.filename), artworkBytes, {
      mode: 0o600,
    }),
    writeFile(
      path.join(outputDir, "manifest.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      {
        mode: 0o600,
      },
    ),
  ]);
  console.log(
    JSON.stringify({
      outputDir,
      signId: SIGN_ID,
      photoVersionId: photo.id,
      cleanupVersionId: cleanup.id,
      artworkVersionId: artwork.id,
      cleanPlateHash: cleanup.cleanPlateHash,
      artworkHash: artwork.hash,
      nightView: composition.nightView,
      paidCallMade: false,
      cloudWriteMade: false,
    }),
  );
} finally {
  await context?.close().catch(() => {});
  await rm(tempRoot, { recursive: true, force: true });
}

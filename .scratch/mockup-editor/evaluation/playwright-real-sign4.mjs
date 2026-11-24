#!/usr/bin/env node
// Read-only real product-page verification against the selected Project 11 Sign 4
// inputs. Add --click-once only when a paid Gemini request is explicitly intended.
import { createHash } from "node:crypto";
import {
  access,
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  open,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const inputIndex = args.indexOf("--input-dir");
const inputDir = inputIndex >= 0 ? args[inputIndex + 1] : undefined;
const click = args.includes("--click-once");
if (
  !inputDir ||
  !path.isAbsolute(inputDir) ||
  args.some((arg) => !["--input-dir", inputDir, "--click-once"].includes(arg))
) {
  throw new Error("Use --input-dir /absolute/path/to/real-page-input [--click-once]");
}
const base = new URL(process.env.MOCKUP_REAL_BASE_URL ?? "http://localhost:3019");
if (
  base.protocol !== "http:" ||
  !["localhost", "127.0.0.1"].includes(base.hostname) ||
  base.pathname !== "/" ||
  base.search ||
  base.hash ||
  base.username ||
  base.password
) {
  throw new Error("MOCKUP_REAL_BASE_URL must be a local HTTP origin");
}
const manifest = JSON.parse(await readFile(path.join(inputDir, "manifest.json"), "utf8"));
if (
  manifest.kind !== "TASK22_REAL_PAGE_INPUT" ||
  manifest.projectId !== "11" ||
  manifest.signId !== "38" ||
  manifest.photoVersionId !== "19" ||
  manifest.cleanupVersionId !== "8" ||
  manifest.artworkVersionId !== "1" ||
  manifest.paidCallMade !== false ||
  manifest.cloudWriteMade !== false
) {
  throw new Error("Real-page input provenance or selected asset IDs changed");
}
const chromeRoot = path.join(os.homedir(), "Library/Application Support/Google/Chrome");
const tempRoot = await mkdtemp(path.join("/private/tmp", "signflow-mockup-playwright-"));
await chmod(tempRoot, 0o700);
const tempProfileRoot = path.join(tempRoot, "chrome-profile");
const runDir = path.join(here, "runs", "playwright-project11-sign4");
await mkdir(runDir, { recursive: true });
const markerPath = path.join(runDir, "click-attempt.json");
let context;

function originUrl(route) {
  return new URL(route, base).toString();
}

async function copyIfPresent(source, destination) {
  try {
    await access(source);
  } catch {
    return;
  }
  await mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
  await copyFile(source, destination);
}

async function prepareEphemeralProfile() {
  const state = JSON.parse(await readFile(path.join(chromeRoot, "Local State"), "utf8"));
  const profileName = state?.profile?.last_used;
  if (typeof profileName !== "string" || !/^(Default|Profile [1-9]\d*)$/.test(profileName)) {
    throw new Error("Chrome active profile unavailable");
  }
  const source = path.join(chromeRoot, profileName);
  const target = path.join(tempProfileRoot, profileName);
  await mkdir(target, { recursive: true, mode: 0o700 });
  await copyFile(path.join(chromeRoot, "Local State"), path.join(tempProfileRoot, "Local State"));
  for (const file of ["Cookies", "Cookies-journal", "Preferences", "Secure Preferences"]) {
    await copyIfPresent(path.join(source, file), path.join(target, file));
  }
  for (const file of ["Cookies", "Cookies-journal"]) {
    await copyIfPresent(path.join(source, "Network", file), path.join(target, "Network", file));
  }
  return profileName;
}

function safeJob(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    id: raw.id ?? null,
    status: raw.status ?? null,
    cleanupVersionId: raw.cleanupVersionId ?? null,
    hasDayImage: Boolean(raw.dayUrl),
    hasNightImage: Boolean(raw.nightUrl),
    errorCode: raw.errorCode ?? null,
  };
}

async function readCurrent() {
  const query = new URLSearchParams({ signId: manifest.signId, photoVersionId: manifest.photoVersionId });
  const response = await context.request.get(originUrl(`/api/projects/11/mockup/generation?${query}`), { timeout: 45_000 });
  const raw = response.ok() ? await response.json() : {};
  return {
    httpStatus: response.status(),
    code: raw.code ?? null,
    job: safeJob(raw.job),
  };
}

const evidence = {
  kind: "TASK22_REAL_PLAYWRIGHT_E2E",
  atUtc: new Date().toISOString(),
  origin: base.origin,
  inputManifest: path.relative(here, path.join(inputDir, "manifest.json")),
  projectId: manifest.projectId,
  signId: manifest.signId,
  photoVersionId: manifest.photoVersionId,
  cleanupVersionId: manifest.cleanupVersionId,
  artworkVersionId: manifest.artworkVersionId,
  selectedComposition: manifest.composition,
  selectedPlacement: manifest.placement,
  clickRequested: click,
  clickMade: false,
};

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
  await context.addInitScript(({ origin, composition, artworkId, photoId, placement }) => {
    if (window.location.origin !== origin) return;
    window.localStorage.setItem("signflow:mockup-composition:11", JSON.stringify(composition));
    window.localStorage.setItem("signflow:mockup-artworks:11", JSON.stringify([artworkId]));
    window.localStorage.setItem(
      `signflow:mockup-artwork-placement:11:${photoId}`,
      JSON.stringify({ [artworkId]: { x: placement.centerX, y: placement.centerY, width: placement.widthRatio } }),
    );
  }, {
    origin: base.origin,
    composition: manifest.composition,
    artworkId: manifest.artworkVersionId,
    photoId: manifest.photoVersionId,
    placement: manifest.placement,
  });
  const workspaceResponse = await context.request.get(originUrl("/api/projects/11/mockup"), { timeout: 45_000 });
  if (!workspaceResponse.ok()) throw new Error(`Authenticated workspace HTTP ${workspaceResponse.status()}`);
  const workspaceBody = await workspaceResponse.json();
  const sign = workspaceBody?.workspace?.signs?.find((entry) => String(entry.id) === manifest.signId);
  const photo = sign?.photos?.find((entry) => String(entry.id) === manifest.photoVersionId);
  const artwork = workspaceBody?.workspace?.signs?.flatMap((entry) => entry.artworks ?? [])
    .find((entry) => String(entry.id) === manifest.artworkVersionId);
  const cleanup = sign?.cleanups?.find((entry) => String(entry.id) === manifest.cleanupVersionId);
  if (
    sign?.name !== "Sign 4" ||
    !photo || !artwork || !cleanup ||
    String(photo.activeCleanupVersionId) !== manifest.cleanupVersionId ||
    cleanup.clean_plate_hash !== manifest.cleanPlate.hash ||
    artwork.content_hash !== manifest.artwork.hash
  ) {
    throw new Error("Live Project 11 assets do not match the selected real input manifest");
  }
  evidence.workspaceVerified = true;
  evidence.photoCountForSign = sign.photos.length;
  const response = await page.goto(originUrl("/projects/11/mockups/new?signId=38"), {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  evidence.pageHttpStatus = response?.status() ?? null;
  await page.getByRole("heading", { name: "Sign 4" }).waitFor({ timeout: 90_000 });
  await page.getByRole("region", { name: "Photo for Sign 4" }).waitFor({ timeout: 30_000 });
  const selectedThumbnail = page.locator('button[aria-label^="View Sign 4, photo "][aria-pressed="true"]');
  if (await selectedThumbnail.count() !== 1 || sign.photos.length !== 1) {
    throw new Error("Selected Sign 5 photo cannot be verified without changing the live selection");
  }
  const selectedState = await page.evaluate(() => ({
    artworkIds: JSON.parse(window.localStorage.getItem("signflow:mockup-artworks:11") ?? "null"),
    composition: JSON.parse(window.localStorage.getItem("signflow:mockup-composition:11") ?? "null"),
    placement: JSON.parse(window.localStorage.getItem("signflow:mockup-artwork-placement:11:19") ?? "null"),
  }));
  if (
    JSON.stringify(selectedState.artworkIds) !== JSON.stringify([manifest.artworkVersionId]) ||
    JSON.stringify(selectedState.composition) !== JSON.stringify(manifest.composition) ||
    selectedState.placement?.[manifest.artworkVersionId]?.x !== manifest.placement.centerX ||
    selectedState.placement?.[manifest.artworkVersionId]?.y !== manifest.placement.centerY ||
    selectedState.placement?.[manifest.artworkVersionId]?.width !== manifest.placement.widthRatio
  ) {
    throw new Error("Playwright page did not load the frozen real Composition/artwork/placement");
  }
  evidence.pageSelectionVerified = true;
  const previewGroup = page.getByRole("group", { name: "Mockup preview mode" });
  const groupButton = page.getByRole("button", { name: "Group" });
  const previewBox = await previewGroup.boundingBox();
  const groupBox = await groupButton.boundingBox();
  evidence.previewSelectorVisible = (await previewGroup.count()) === 1;
  evidence.previewSelectorBeforeGroup = Boolean(
    previewBox && groupBox && previewBox.x + previewBox.width <= groupBox.x,
  );
  const dayButton = previewGroup.getByRole("button", { name: "Day" });
  const nightButton = previewGroup.getByRole("button", { name: "Night" });
  evidence.nightPreviewAvailable = await nightButton.isEnabled();
  const afterImage = page.locator('img[alt="After cleanup"]');
  await afterImage.waitFor({ state: "visible", timeout: 60_000 });
  const initialPreviewSrc = await afterImage.evaluate((image) => image.currentSrc);
  const previewGenerationPosts = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/api/projects/11/mockup/generation"
    ) previewGenerationPosts.push("POST");
  });
  await dayButton.click();
  await page.waitForFunction(
    () => document.querySelector('img[alt="After cleanup"]')?.complete &&
      document.querySelector('img[alt="After cleanup"]')?.naturalWidth > 0,
    { timeout: 30_000 },
  );
  evidence.dayPressedAfterClick = await dayButton.getAttribute("aria-pressed");
  const dayPreviewSrc = await afterImage.evaluate((image) => image.currentSrc);
  await page.screenshot({ path: path.join(runDir, "day-preview.png"), fullPage: true });
  await nightButton.click();
  await page.waitForFunction(
    () => document.querySelector('img[alt="After cleanup"]')?.complete &&
      document.querySelector('img[alt="After cleanup"]')?.naturalWidth > 0,
    { timeout: 30_000 },
  );
  evidence.nightPressedAfterClick = await nightButton.getAttribute("aria-pressed");
  const nightPreviewSrc = await afterImage.evaluate((image) => image.currentSrc);
  await page.screenshot({ path: path.join(runDir, "night-preview.png"), fullPage: true });
  evidence.previewImageChanged = dayPreviewSrc !== nightPreviewSrc;
  evidence.previewSelectionChangedSavedImage = initialPreviewSrc !== dayPreviewSrc && dayPreviewSrc !== nightPreviewSrc;
  evidence.previewGenerationPostCount = previewGenerationPosts.length;
  evidence.generateEnabled = await page.getByRole("button", { name: "Generate Mockup" }).isEnabled();
  evidence.before = await readCurrent();
  await page.screenshot({ path: path.join(runDir, "before.png"), fullPage: true });
  if (evidence.before.httpStatus !== 200) {
    throw new Error(`Current generation status read failed: ${evidence.before.code ?? evidence.before.httpStatus}`);
  }
  if (evidence.before.job && ["QUEUED", "RUNNING"].includes(evidence.before.job.status)) {
    evidence.clickSkippedReason = "EXISTING_JOB_RUNNING";
  } else if (click) {
    // Create this file exclusively *before* clicking, so a rerun cannot make
    // another paid submission after a lost response or long-running worker.
    const marker = await open(markerPath, "wx", 0o600);
    await marker.writeFile(JSON.stringify({ atUtc: new Date().toISOString(), inputManifest: evidence.inputManifest }));
    await marker.close();
    let submitted;
    page.on("request", (request) => {
      if (request.method() !== "POST" || new URL(request.url()).pathname !== "/api/projects/11/mockup/generation") return;
      const body = request.postDataJSON();
      submitted = {
        bodySha256: createHash("sha256").update(request.postData() ?? "").digest("hex"),
        signId: body.signId,
        photoVersionId: body.photoVersionId,
        cleanupVersionId: body.cleanupVersionId,
        artworkVersionId: body.artworkVersionId,
        spec: body.spec,
        placement: body.placement,
        nightView: body.nightView,
        hasPhotosArray: Object.hasOwn(body, "photos"),
      };
    });
    const postResponsePromise = page.waitForResponse((item) => item.request().method() === "POST" && new URL(item.url()).pathname === "/api/projects/11/mockup/generation", { timeout: 90_000 });
    await page.getByRole("button", { name: "Generate Mockup" }).click();
    evidence.clickMade = true;
    const postResponse = await postResponsePromise;
    const postBody = await postResponse.json().catch(() => ({}));
    evidence.submitted = submitted ?? null;
    evidence.post = {
      httpStatus: postResponse.status(),
      code: postBody.code ?? null,
      jobId: postBody.jobId ?? null,
      status: postBody.status ?? null,
    };
    evidence.uiAfterPost = await page.locator('main').innerText().then((text) =>
      text.split("\n").filter((line) => /Mockup generation|Mockup could|Generating your 3D sign|saved image/i.test(line)).slice(0, 5),
    );
    await page.screenshot({ path: path.join(runDir, "after-post.png"), fullPage: true });
  }
  if (evidence.post?.httpStatus === 202 || evidence.clickSkippedReason === "EXISTING_JOB_RUNNING") {
    const startedAt = Date.now();
    const polls = [];
    do {
      const current = await readCurrent();
      polls.push({ elapsedMs: Date.now() - startedAt, ...current });
      if (current.job && !["QUEUED", "RUNNING"].includes(current.job.status)) break;
      await new Promise((resolve) => setTimeout(resolve, 3_000));
    } while (Date.now() - startedAt < 6 * 60_000);
    evidence.polls = polls;
    const last = polls.at(-1);
    if (last?.job?.status === "SUCCEEDED") {
      await page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
      await page.getByRole("heading", { name: "Sign 4" }).waitFor({ timeout: 90_000 });
      evidence.reloadHasSavedImage = await page.locator('section[aria-label="Photo for Sign 4"] img').count() > 0;
      await page.screenshot({ path: path.join(runDir, "saved-after-reload.png"), fullPage: true });
    }
  }
} catch (error) {
  const message = error instanceof Error ? error.message : "UNKNOWN_FAILURE";
  evidence.failure = message.includes("launchPersistentContext")
    ? "CHROME_LAUNCH_FAILED"
    : message.replace(/https?:\/\/\S+/g, "[URL_REDACTED]");
} finally {
  if (context) await context.close();
  await rm(tempRoot, { recursive: true, force: true });
  await writeFile(path.join(runDir, "evidence.json"), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({
    evidencePath: path.join(runDir, "evidence.json"),
    workspaceVerified: evidence.workspaceVerified ?? false,
    pageSelectionVerified: evidence.pageSelectionVerified ?? false,
    before: evidence.before ?? null,
    clickMade: evidence.clickMade,
    submitted: evidence.submitted ?? null,
    post: evidence.post ?? null,
    finalJob: evidence.polls?.at(-1)?.job ?? null,
    failure: evidence.failure ?? null,
  }, null, 2));
}
if (evidence.failure) process.exitCode = 1;

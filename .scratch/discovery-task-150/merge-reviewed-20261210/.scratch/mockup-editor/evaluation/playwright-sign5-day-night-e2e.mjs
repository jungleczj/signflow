#!/usr/bin/env node
// Real product-page verification of Project 11 Sign 5 DAY/NIGHT rendering and previews.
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
const generateOnce = args.includes("--generate-once");
if (
  !inputDir ||
  !path.isAbsolute(inputDir) ||
  args.some(
    (arg) => !["--input-dir", inputDir, "--generate-once"].includes(arg),
  ) ||
  inputIndex !== 0 ||
  args.length !== (generateOnce ? 3 : 2)
) {
  throw new Error(
    "Use --input-dir /absolute/path/to/real-sign5-page-input [--generate-once]",
  );
}
const base = new URL(
  process.env.MOCKUP_REAL_BASE_URL ?? "http://localhost:3019",
);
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
const manifest = JSON.parse(
  await readFile(path.join(inputDir, "manifest.json"), "utf8"),
);
if (
  manifest.kind !== "TASK22_REAL_PAGE_INPUT" ||
  manifest.projectId !== "11" ||
  manifest.signId !== "39" ||
  manifest.photoVersionId !== "20" ||
  manifest.cleanupVersionId !== "14" ||
  manifest.artworkVersionId !== "1" ||
  manifest.paidCallMade !== false ||
  manifest.cloudWriteMade !== false
) {
  throw new Error("Real-page input provenance or selected asset IDs changed");
}
const chromeRoot = path.join(
  os.homedir(),
  "Library/Application Support/Google/Chrome",
);
const tempRoot = await mkdtemp(
  path.join("/private/tmp", "signflow-mockup-playwright-"),
);
await chmod(tempRoot, 0o700);
const tempProfileRoot = path.join(tempRoot, "chrome-profile");
const runDir = path.join(
  here,
  "runs",
  generateOnce
    ? "playwright-project11-sign5-day-night-prompt-hash"
    : "playwright-project11-sign5-day-night-readback-check",
);
await mkdir(runDir, { recursive: true });
const generationMarkerPath = path.join(
  runDir,
  "single-generation-attempt.json",
);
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
  const state = JSON.parse(
    await readFile(path.join(chromeRoot, "Local State"), "utf8"),
  );
  const profileName = state?.profile?.last_used;
  if (
    typeof profileName !== "string" ||
    !/^(Default|Profile [1-9]\d*)$/.test(profileName)
  ) {
    throw new Error("Chrome active profile unavailable");
  }
  const source = path.join(chromeRoot, profileName);
  const target = path.join(tempProfileRoot, profileName);
  await mkdir(target, { recursive: true, mode: 0o700 });
  await copyFile(
    path.join(chromeRoot, "Local State"),
    path.join(tempProfileRoot, "Local State"),
  );
  for (const file of [
    "Cookies",
    "Cookies-journal",
    "Preferences",
    "Secure Preferences",
  ]) {
    await copyIfPresent(path.join(source, file), path.join(target, file));
  }
  for (const file of ["Cookies", "Cookies-journal"]) {
    await copyIfPresent(
      path.join(source, "Network", file),
      path.join(target, "Network", file),
    );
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

async function readCurrent(jobId) {
  const query = jobId
    ? new URLSearchParams({ jobId })
    : new URLSearchParams({
        signId: manifest.signId,
        photoVersionId: manifest.photoVersionId,
      });
  const response = await context.request.get(
    originUrl(`/api/projects/11/mockup/generation?${query}`),
    { timeout: 45_000 },
  );
  const raw = response.ok() ? await response.json() : {};
  return {
    httpStatus: response.status(),
    code: raw.code ?? null,
    job: safeJob(raw.job),
  };
}

const evidence = {
  kind: "TASK24_PLAYWRIGHT_DAY_NIGHT_E2E",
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
  singleGenerationRequested: generateOnce,
  generationButtonClicked: false,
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
  await context.addInitScript(
    ({ origin, composition, artworkId, photoId, placement }) => {
      if (window.location.origin !== origin) return;
      window.localStorage.setItem(
        "signflow:mockup-composition:11",
        JSON.stringify(composition),
      );
      window.localStorage.setItem(
        "signflow:mockup-artworks:11",
        JSON.stringify([artworkId]),
      );
      window.localStorage.setItem(
        `signflow:mockup-artwork-placement:11:${photoId}`,
        JSON.stringify({
          [artworkId]: {
            x: placement.centerX,
            y: placement.centerY,
            width: placement.widthRatio,
          },
        }),
      );
    },
    {
      origin: base.origin,
      composition: manifest.composition,
      artworkId: manifest.artworkVersionId,
      photoId: manifest.photoVersionId,
      placement: manifest.placement,
    },
  );
  const workspaceResponse = await context.request.get(
    originUrl("/api/projects/11/mockup"),
    { timeout: 45_000 },
  );
  if (!workspaceResponse.ok())
    throw new Error(
      `Authenticated workspace HTTP ${workspaceResponse.status()}`,
    );
  const workspaceBody = await workspaceResponse.json();
  const sign = workspaceBody?.workspace?.signs?.find(
    (entry) => String(entry.id) === manifest.signId,
  );
  const photo = sign?.photos?.find(
    (entry) => String(entry.id) === manifest.photoVersionId,
  );
  const artwork = workspaceBody?.workspace?.signs
    ?.flatMap((entry) => entry.artworks ?? [])
    .find((entry) => String(entry.id) === manifest.artworkVersionId);
  const cleanup = sign?.cleanups?.find(
    (entry) => String(entry.id) === manifest.cleanupVersionId,
  );
  if (
    sign?.name !== "Sign 5" ||
    !photo ||
    !artwork ||
    !cleanup ||
    String(photo.activeCleanupVersionId) !== manifest.cleanupVersionId ||
    cleanup.clean_plate_hash !== manifest.cleanPlate.hash ||
    artwork.content_hash !== manifest.artwork.hash
  ) {
    throw new Error(
      "Live Project 11 assets do not match the selected real input manifest",
    );
  }
  evidence.workspaceVerified = true;
  evidence.photoCountForSign = sign.photos.length;
  const response = await page.goto(
    originUrl("/projects/11/mockups/new?signId=39"),
    {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    },
  );
  evidence.pageHttpStatus = response?.status() ?? null;
  await page
    .getByRole("heading", { name: "Sign 5" })
    .waitFor({ timeout: 90_000 });
  await page
    .getByRole("region", { name: "Photo for Sign 5" })
    .waitFor({ timeout: 30_000 });
  const selectedThumbnail = page.locator(
    'button[aria-label^="View Sign 5, photo "][aria-pressed="true"]',
  );
  if ((await selectedThumbnail.count()) !== 1 || sign.photos.length !== 1) {
    throw new Error(
      "Selected Sign 5 photo cannot be verified without changing the live selection",
    );
  }
  const selectedState = await page.evaluate(() => ({
    artworkIds: JSON.parse(
      window.localStorage.getItem("signflow:mockup-artworks:11") ?? "null",
    ),
    composition: JSON.parse(
      window.localStorage.getItem("signflow:mockup-composition:11") ?? "null",
    ),
    placement: JSON.parse(
      window.localStorage.getItem("signflow:mockup-artwork-placement:11:20") ??
        "null",
    ),
  }));
  if (
    JSON.stringify(selectedState.artworkIds) !==
      JSON.stringify([manifest.artworkVersionId]) ||
    JSON.stringify(selectedState.composition) !==
      JSON.stringify(manifest.composition) ||
    selectedState.placement?.[manifest.artworkVersionId]?.x !==
      manifest.placement.centerX ||
    selectedState.placement?.[manifest.artworkVersionId]?.y !==
      manifest.placement.centerY ||
    selectedState.placement?.[manifest.artworkVersionId]?.width !==
      manifest.placement.widthRatio
  ) {
    throw new Error(
      "Playwright page did not load the frozen real Composition/artwork/placement",
    );
  }
  evidence.pageSelectionVerified = true;
  const previewGenerationPosts = [];
  let submittedInput = null;
  page.on("request", (request) => {
    if (
      request.method() !== "POST" ||
      new URL(request.url()).pathname !== "/api/projects/11/mockup/generation"
    )
      return;
    previewGenerationPosts.push("POST");
    const body = request.postDataJSON();
    submittedInput = {
      signId: body.signId,
      photoVersionId: body.photoVersionId,
      cleanupVersionId: body.cleanupVersionId,
      artworkVersionId: body.artworkVersionId,
      nightView: body.nightView,
      hasPhotosArray: Object.hasOwn(body, "photos"),
    };
  });
  evidence.initialGeneration = await readCurrent();
  if (generateOnce) {
    if (
      evidence.initialGeneration.job &&
      ["QUEUED", "RUNNING"].includes(evidence.initialGeneration.job.status)
    ) {
      throw new Error("AN_EXISTING_SIGN5_GENERATION_IS_RUNNING");
    }
    if (
      !(await page.getByRole("button", { name: "Generate Mockup" }).isEnabled())
    ) {
      throw new Error("SIGN5_GENERATE_BUTTON_DISABLED");
    }
    const marker = await open(generationMarkerPath, "wx", 0o600);
    await marker.writeFile(
      JSON.stringify({
        atUtc: new Date().toISOString(),
        signId: manifest.signId,
        photoVersionId: manifest.photoVersionId,
      }),
    );
    await marker.close();
    const responsePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname ===
          "/api/projects/11/mockup/generation",
      { timeout: 90_000 },
    );
    await page.getByRole("button", { name: "Generate Mockup" }).click();
    evidence.generationButtonClicked = true;
    const response = await responsePromise;
    const body = await response.json().catch(() => ({}));
    evidence.generationPost = {
      httpStatus: response.status(),
      code: body.code ?? null,
      jobId: body.jobId ?? null,
      status: body.status ?? null,
      submittedInput,
    };
    if (response.status() !== 202) {
      throw new Error(`SIGN5_GENERATION_START_HTTP_${response.status()}`);
    }
    const startedAt = Date.now();
    const polls = [];
    const startedJobId = typeof body.jobId === "string" ? body.jobId : null;
    if (!startedJobId) throw new Error("SIGN5_GENERATION_JOB_ID_MISSING");
    do {
      const current = await readCurrent(startedJobId);
      polls.push({ elapsedMs: Date.now() - startedAt, ...current });
      if (current.job && !["QUEUED", "RUNNING"].includes(current.job.status))
        break;
      await new Promise((resolve) => setTimeout(resolve, 3_000));
    } while (Date.now() - startedAt < 6 * 60_000);
    evidence.generationPolls = polls;
    const finalJob = polls.at(-1)?.job;
    if (finalJob?.status !== "SUCCEEDED") {
      throw new Error(
        `SIGN5_GENERATION_FINAL_${finalJob?.status ?? "UNKNOWN"}`,
      );
    }
    await page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
    await page
      .getByRole("heading", { name: "Sign 5" })
      .waitFor({ timeout: 90_000 });
  }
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
  await page.waitForFunction(
    () => {
      const group = document.querySelector(
        '[role="group"][aria-label="Mockup preview mode"]',
      );
      const nightButton = Array.from(
        group?.querySelectorAll("button") ?? [],
      ).find((button) => button.textContent?.trim() === "Night");
      return nightButton !== undefined && !nightButton.disabled;
    },
    { timeout: 60_000 },
  );
  evidence.nightPreviewAvailable = await nightButton.isEnabled();
  const afterImage = page.locator('img[alt="After cleanup"]');
  await afterImage.waitFor({ state: "visible", timeout: 60_000 });
  const initialPreviewSrc = await afterImage.evaluate(
    (image) => image.currentSrc,
  );
  const generationPostCountBeforePreview = previewGenerationPosts.length;
  if ((await dayButton.getAttribute("aria-pressed")) !== "true") {
    await dayButton.click();
    await page.waitForFunction(
      (previousSrc) => {
        const image = document.querySelector('img[alt="After cleanup"]');
        return (
          image?.currentSrc !== previousSrc &&
          image?.complete &&
          image?.naturalWidth > 0
        );
      },
      initialPreviewSrc,
      { timeout: 30_000 },
    );
  }
  evidence.dayPressedAfterClick = await dayButton.getAttribute("aria-pressed");
  const dayPreviewSrc = await afterImage.evaluate((image) => image.currentSrc);
  await page.screenshot({
    path: path.join(runDir, "day-preview.png"),
    fullPage: true,
  });
  if (evidence.nightPreviewAvailable) {
    await nightButton.click();
    await page.waitForFunction(
      (previousSrc) => {
        const image = document.querySelector('img[alt="After cleanup"]');
        return (
          image?.currentSrc !== previousSrc &&
          image?.complete &&
          image?.naturalWidth > 0
        );
      },
      dayPreviewSrc,
      { timeout: 30_000 },
    );
    evidence.nightPressedAfterClick =
      await nightButton.getAttribute("aria-pressed");
    const nightPreviewSrc = await afterImage.evaluate(
      (image) => image.currentSrc,
    );
    await page.screenshot({
      path: path.join(runDir, "night-preview.png"),
      fullPage: true,
    });
    evidence.previewImageChanged = dayPreviewSrc !== nightPreviewSrc;
  } else {
    evidence.nightPressedAfterClick =
      await nightButton.getAttribute("aria-pressed");
    evidence.nightUnavailableReason = "NO_SAVED_NIGHT_IMAGE";
    evidence.previewImageChanged = false;
  }
  evidence.previewSelectionChangedSavedImage =
    dayPreviewSrc !== initialPreviewSrc || evidence.previewImageChanged;
  evidence.previewGenerationPostCount = previewGenerationPosts.length;
  evidence.previewGenerationPostCount -= generationPostCountBeforePreview;
  evidence.before = await readCurrent();
  await page.screenshot({
    path: path.join(runDir, "before.png"),
    fullPage: true,
  });
  if (evidence.before.httpStatus !== 200) {
    throw new Error(
      `Current generation status read failed: ${evidence.before.code ?? evidence.before.httpStatus}`,
    );
  }
} catch (error) {
  const message = error instanceof Error ? error.message : "UNKNOWN_FAILURE";
  evidence.failure = message.includes("launchPersistentContext")
    ? "CHROME_LAUNCH_FAILED"
    : message.replace(/https?:\/\/\S+/g, "[URL_REDACTED]");
} finally {
  if (context) await context.close();
  await rm(tempRoot, { recursive: true, force: true });
  await writeFile(
    path.join(runDir, "evidence.json"),
    JSON.stringify(evidence, null, 2),
  );
  console.log(
    JSON.stringify(
      {
        evidencePath: path.join(runDir, "evidence.json"),
        workspaceVerified: evidence.workspaceVerified ?? false,
        pageSelectionVerified: evidence.pageSelectionVerified ?? false,
        before: evidence.before ?? null,
        previewSelectorVisible: evidence.previewSelectorVisible ?? false,
        nightPreviewAvailable: evidence.nightPreviewAvailable ?? false,
        previewImageChanged: evidence.previewImageChanged ?? false,
        generationPost: evidence.generationPost ?? null,
        previewGenerationPostCount: evidence.previewGenerationPostCount ?? null,
        job: evidence.before?.job ?? null,
        failure: evidence.failure ?? null,
      },
      null,
      2,
    ),
  );
}
if (evidence.failure) process.exitCode = 1;

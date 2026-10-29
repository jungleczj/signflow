import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import {
  access,
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { chromium } from "playwright";

const chromeRoot = path.join(
  os.homedir(),
  "Library/Application Support/Google/Chrome",
);
const localStatePath = path.join(chromeRoot, "Local State");
const tempRoot = await mkdtemp(
  path.join("/private/tmp", "signflow-cleanup-chrome-auth-"),
);
const tempProfileRoot = path.join(tempRoot, "chrome-profile");
const storageStatePath = path.join(tempRoot, "playwright-storage-state.json");

async function copyWhenPresent(source, destination) {
  try {
    await access(source);
  } catch {
    return;
  }
  await copyFile(source, destination);
}

async function prepareEphemeralProfile() {
  const localState = JSON.parse(await readFile(localStatePath, "utf8"));
  const profileName = localState?.profile?.last_used;
  if (
    typeof profileName !== "string" ||
    profileName.length === 0 ||
    profileName.includes("/") ||
    profileName.includes("\\")
  ) {
    throw new Error("Chrome does not expose a safe last-used profile name.");
  }

  const sourceProfile = path.join(chromeRoot, profileName);
  const targetProfile = path.join(tempProfileRoot, profileName);
  await mkdir(targetProfile, { recursive: true, mode: 0o700 });
  await copyFile(localStatePath, path.join(tempProfileRoot, "Local State"));
  for (const fileName of [
    "Cookies",
    "Cookies-journal",
    "Preferences",
    "Secure Preferences",
  ]) {
    await copyWhenPresent(
      path.join(sourceProfile, fileName),
      path.join(targetProfile, fileName),
    );
  }
  await chmod(tempProfileRoot, 0o700);
  return profileName;
}

async function exportEphemeralStorageState(profileName, inventoryOnly) {
  const context = await chromium.launchPersistentContext(tempProfileRoot, {
    channel: "chrome",
    headless: true,
    // Playwright normally adds mock-keychain flags for hermetic tests. Those
    // flags cannot decrypt cookies created by the user's installed Chrome.
    ignoreDefaultArgs: ["--use-mock-keychain", "--password-store=basic"],
    args: [
      `--profile-directory=${profileName}`,
      "--password-store=keychain",
      "--disable-extensions",
    ],
  });

  try {
    const baseUrl = process.env.E2E_BASE_URL ?? "http://localhost:3000";
    const projectId = process.env.CLEANUP_E2E_PROJECT_ID ?? "11";
    const page = await context.newPage();
    await page.goto(
      new URL(
        `/projects/${encodeURIComponent(projectId)}/mockups/new`,
        baseUrl,
      ).toString(),
      { waitUntil: "domcontentloaded", timeout: 30_000 },
    );
    const response = await context.request.get(
      new URL(
        `/api/projects/${encodeURIComponent(projectId)}/mockup`,
        baseUrl,
      ).toString(),
    );
    if (!response.ok()) {
      throw new Error(
        `Copied Chrome session cannot access Project ${projectId} (HTTP ${response.status()}).`,
      );
    }
    const probeAssetHash = process.env.CLEANUP_E2E_PROBE_ASSET_HASH;
    if (probeAssetHash) {
      if (!/^[0-9a-f]{64}$/.test(probeAssetHash))
        throw new Error("CLEANUP_E2E_PROBE_ASSET_HASH_INVALID");
      const assetResponse = await context.request.get(
        new URL(
          `/api/projects/${encodeURIComponent(projectId)}/assets/${probeAssetHash}`,
          baseUrl,
        ).toString(),
        { maxRedirects: 0 },
      );
      const signedUrl = assetResponse.headers().location;
      if (assetResponse.status() !== 307 || !signedUrl)
        throw new Error(
          `Asset signing failed (HTTP ${assetResponse.status()}).`,
        );
      const metadataStarted = Date.now();
      const metadata = await fetch(signedUrl, {
        method: "HEAD",
        redirect: "error",
        signal: AbortSignal.timeout(20_000),
      });
      const total = Number(metadata.headers.get("content-length"));
      if (!metadata.ok || !Number.isSafeInteger(total) || total <= 0)
        throw new Error(`Asset metadata failed (HTTP ${metadata.status}).`);
      const chunks = [];
      const digest = createHash("sha256");
      for (let start = 0; start < total; start += 256 * 1024) {
        const end = Math.min(total - 1, start + 256 * 1024 - 1);
        const started = Date.now();
        try {
          const part = await fetch(signedUrl, {
            headers: { range: `bytes=${start}-${end}` },
            redirect: "error",
            signal: AbortSignal.timeout(20_000),
          });
          const bytes = Buffer.from(await part.arrayBuffer());
          digest.update(bytes);
          chunks.push({
            start,
            end,
            status: part.status,
            byteLength: bytes.byteLength,
            elapsedMs: Date.now() - started,
          });
        } catch (failure) {
          chunks.push({
            start,
            end,
            error: failure instanceof Error ? failure.name : "UNKNOWN_FAILURE",
            elapsedMs: Date.now() - started,
          });
          break;
        }
      }
      console.log(
        JSON.stringify(
          {
            assetHash: probeAssetHash,
            metadata: {
              status: metadata.status,
              total,
              elapsedMs: Date.now() - metadataStarted,
            },
            chunks,
            complete:
              chunks.reduce(
                (sum, chunk) => sum + (chunk.byteLength ?? 0),
                0,
              ) === total,
            hashMatches:
              chunks.reduce(
                (sum, chunk) => sum + (chunk.byteLength ?? 0),
                0,
              ) === total && digest.digest("hex") === probeAssetHash,
          },
          null,
          2,
        ),
      );
      return;
    }
    if (inventoryOnly) {
      const body = await response.json();
      const signs = Array.isArray(body?.workspace?.signs)
        ? body.workspace.signs
        : [];
      const inventory = [];
      for (const sign of signs) {
        const photos = Array.isArray(sign?.photos) ? sign.photos : [];
        for (const photo of photos) {
          if (typeof sign?.id !== "string" || typeof photo?.id !== "string")
            continue;
          const cleanupUrl = new URL(
            `/api/projects/${encodeURIComponent(projectId)}/mockup/cleanup-session`,
            baseUrl,
          );
          cleanupUrl.searchParams.set("signId", sign.id);
          cleanupUrl.searchParams.set("photoVersionId", photo.id);
          const cleanup = await context.request.get(cleanupUrl.toString());
          const cleanupBody = cleanup.ok() ? await cleanup.json() : null;
          inventory.push({
            signId: sign.id,
            signName: typeof sign?.name === "string" ? sign.name : null,
            photoVersionId: photo.id,
            httpStatus: cleanup.status(),
            sessionStatus: cleanupBody?.workspace?.session?.status ?? null,
            activeCleanupVersionId:
              cleanupBody?.workspace?.session?.activeCleanupVersionId ?? null,
            jobs: Array.isArray(cleanupBody?.workspace?.jobs)
              ? cleanupBody.workspace.jobs.map((job) => ({
                  id: job?.id ?? null,
                  operation: job?.operation ?? null,
                  status: job?.status ?? null,
                  errorCode: job?.errorCode ?? null,
                }))
              : [],
          });
        }
      }
      console.log(JSON.stringify({ projectId, inventory }, null, 2));
    } else {
      const standardCookieFields = new Set([
        "name",
        "value",
        "domain",
        "path",
        "expires",
        "httpOnly",
        "secure",
        "sameSite",
      ]);
      const cookies = (await context.cookies(baseUrl)).map((cookie) =>
        Object.fromEntries(
          Object.entries(cookie).filter(([key]) =>
            standardCookieFields.has(key),
          ),
        ),
      );
      await writeFile(
        storageStatePath,
        JSON.stringify({ cookies, origins: [] }),
        { mode: 0o600 },
      );
      await chmod(storageStatePath, 0o600);
    }
  } finally {
    await context.close();
  }
}

async function runRealJourney(extraArguments) {
  const spec = process.env.CLEANUP_E2E_SPEC ?? "cleanup-real-journeys.spec.ts";
  if (
    ![
      "cleanup-real-journeys.spec.ts",
      "cleanup-real-single-photo.spec.ts",
    ].includes(spec)
  )
    throw new Error("Unsupported Cleanup E2E spec.");
  const child = spawn(
    "pnpm",
    [
      "exec",
      "playwright",
      "test",
      `tests/e2e/${spec}`,
      "--headed",
      "--workers=1",
      "--retries=0",
      ...extraArguments,
    ],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        CLEANUP_E2E_STORAGE_STATE: storageStatePath,
      },
      shell: false,
      stdio: ["inherit", "pipe", "pipe"],
    },
  );
  const forward = (stream, target) => {
    const lines = createInterface({ input: stream });
    lines.on("line", (line) => {
      const safe = /^\s*- cookie:/i.test(line)
        ? "    - cookie: [REDACTED]"
        : line.replace(
            /sb-[a-z0-9-]+-auth-token(?:\.\d+)?=[^;\s]+/gi,
            "supabase-auth-token=[REDACTED]",
          );
      target.write(`${safe}\n`);
    });
  };
  forward(child.stdout, process.stdout);
  forward(child.stderr, process.stderr);
  return await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (signal) reject(new Error(`Playwright exited from signal ${signal}.`));
      else resolve(code ?? 1);
    });
  });
}

let exitCode = 1;
try {
  const inventoryOnly = process.argv.includes("--inventory");
  const probeOnly = Boolean(process.env.CLEANUP_E2E_PROBE_ASSET_HASH);
  const profileName = await prepareEphemeralProfile();
  await exportEphemeralStorageState(profileName, inventoryOnly);
  if (inventoryOnly || probeOnly) exitCode = 0;
  else {
    console.log(
      "Authenticated local Project API with an ephemeral Chrome session; starting Playwright.",
    );
    exitCode = await runRealJourney(process.argv.slice(2));
  }
} catch (failure) {
  const category =
    failure instanceof Error && failure.name === "TimeoutError"
      ? "TIMEOUT"
      : "BOOTSTRAP_FAILED";
  console.error(
    `Authenticated Cleanup E2E ${category}; browser request details are suppressed to protect session data.`,
  );
  exitCode = 1;
} finally {
  // The temporary profile and plaintext Playwright storage state both contain
  // session credentials. Remove them even when browser launch or tests fail.
  await rm(tempRoot, { recursive: true, force: true });
}

process.exitCode = exitCode;

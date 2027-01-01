import { readFile } from "node:fs/promises";
import { expect, test } from "playwright/test";
import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "41";
const signId = "7";
const originalA = "a".repeat(64);
const originalB = "b".repeat(64);
const cleanedA = "c".repeat(64);
const refinedA = "d".repeat(64);

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

test("Cleanup directly edits, saves per photo, and refines the latest result", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=cleanup-local-ui-fixture",
  );
  const photo = await readFile(
    "apps/web/public/landing/assets/storefront-before.png",
  );
  const commands: Array<{
    operation: string;
    payload: Record<string, unknown>;
  }> = [];
  let revision = 0;
  let phase = "EMPTY";
  let activeId: string | null = null;
  let generationJobId = "31";
  let generationVersionId = "20";
  let correction = false;
  let terminalFailure: string | null = null;
  let transientStatusReadFailures = 0;
  let pendingStatusReads = 0;
  let completeQueuedJob: (() => void) | null = null;
  let heldCleanupRead: null | {
    started: boolean;
    release: () => void;
    released: Promise<void>;
  } = null;

  const holdNextCleanupRead = () => {
    const release = deferred();
    const gate = {
      started: false,
      release: release.resolve,
      released: release.promise,
    };
    heldCleanupRead = gate;
    return gate;
  };

  await page.route("**/api/projects/41", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          project: {
            id: projectId,
            organization_id: "7",
            client_name: "Cleanup fixture",
            name: "Sign replacement",
            notes: "",
            origin: "MANUAL",
            current_milestone: "details_complete",
            version: 1,
          },
          sites: [],
          contacts: [],
          surveyors: [],
          maps: [],
          signs: [{ id: signId, name: "Main storefront", placements: [] }],
          opportunityLinks: [],
          stageEvents: [],
        },
      }),
    }),
  );
  await page.route("**/api/projects/41/mockup", (route) => {
    const cleanupVersions = activeId
      ? [
          {
            id: "20",
            status: "SUCCEEDED",
            clean_plate_hash: cleanedA,
            created_at: "2026-10-25T00:00:00Z",
            sessionOwned: true,
          },
          ...(activeId === "21"
            ? [
                {
                  id: "21",
                  status: "SUCCEEDED",
                  clean_plate_hash: refinedA,
                  created_at: "2026-10-25T00:01:00Z",
                  sessionOwned: true,
                },
              ]
            : []),
        ]
      : [];
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          projectId,
          organizationId: "7",
          signs: [
            {
              id: signId,
              name: "Main storefront",
              photos: [
                {
                  id: "70",
                  cleanupSessionId: activeId ? "10" : null,
                  activeCleanupVersionId: activeId,
                  content_hash: originalA,
                  mime_type: "image/png",
                  width_pixels: 1536,
                  height_pixels: 1024,
                  created_at: "2026-10-24T00:00:00Z",
                },
                {
                  id: "71",
                  cleanupSessionId: null,
                  activeCleanupVersionId: null,
                  content_hash: originalB,
                  mime_type: "image/png",
                  width_pixels: 1536,
                  height_pixels: 1024,
                  created_at: "2026-10-24T00:00:00Z",
                },
              ],
              measurements: [],
              artworks: [],
              cleanups: cleanupVersions,
              concepts: [],
            },
          ],
        },
        capabilities: { imageCleanup: { available: true, code: "AVAILABLE" } },
      }),
    });
  });
  await page.route("**/api/projects/41/assets/*", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: photo }),
  );
  await page.route(
    "**/api/projects/41/mockup/cleanup-session?**",
    async (route) => {
      const photoId = new URL(route.request().url()).searchParams.get(
        "photoVersionId",
      );
      const requestedSignId = new URL(route.request().url()).searchParams.get(
        "signId",
      );
      if (photoId === "70" && revision > 0 && !activeId && !terminalFailure) {
        pendingStatusReads += 1;
        if (pendingStatusReads > 1 && transientStatusReadFailures < 2) {
          transientStatusReadFailures += 1;
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({
              error: {
                code: "CLEANUP_READ_FAILED",
                traceId: "cleanup-read-jitter-fixture",
              },
            }),
          });
          return;
        }
      }
      const gate = heldCleanupRead;
      if (photoId === "70" && gate) {
        gate.started = true;
        await gate.released;
        if (heldCleanupRead === gate) heldCleanupRead = null;
      }
      const session =
        photoId === "70" && revision
          ? {
              id: "10",
              revision,
              status: phase,
              baselinePhotoVersionId: "70",
              baselineContentHash: originalA,
              activeCleanupVersionId: activeId,
              sourceCurrent: true,
            }
          : null;
      const jobs = session
        ? [
            {
              id: generationJobId,
              sessionId: "10",
              operation: "GENERATE",
              status: terminalFailure
                ? "FAILED"
                : activeId
                  ? "SUCCEEDED"
                  : "QUEUED",
              sessionRevision: terminalFailure ? revision : 1,
              cleanupVersionId: activeId ? "20" : null,
              sourceCleanupVersionId: null,
              correctionGoal: correction ? "REMOVE_RESIDUAL" : null,
              errorCode: terminalFailure,
            },
            ...(correction
              ? [
                  {
                    id: "33",
                    sessionId: "10",
                    operation: "REFINE",
                    status: activeId === "21" ? "SUCCEEDED" : "QUEUED",
                    sessionRevision: 3,
                    cleanupVersionId: activeId === "21" ? "21" : null,
                    sourceCleanupVersionId: "20",
                    errorCode: null,
                  },
                ]
              : []),
          ]
        : [];
      const version = (id: string, jobId: string, hash: string) => ({
        id,
        jobId,
        sessionId: "10",
        photoVersionId: "70",
        contentHash: hash,
        assetUrl: `/api/projects/${projectId}/assets/${hash}`,
        mimeType: "image/png",
        widthPixels: 1536,
        heightPixels: 1024,
        removeMask: [],
        keepMask: [],
        createdAt: "2026-10-25T00:00:00Z",
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          workspace: {
            projectId,
            organizationId: "7",
            signId: requestedSignId,
            photoVersionId: photoId,
            sourceCurrent: true,
            session,
            jobs,
            candidates: [],
            versions:
              activeId || correction
                ? [
                    version("20", "31", cleanedA),
                    ...(activeId === "21"
                      ? [version("21", "33", refinedA)]
                      : []),
                  ]
                : [],
            capability: { available: true, code: "AVAILABLE" },
            operationCapabilities: {
              detect: { available: true, code: "AVAILABLE" },
              refine: { available: true, code: "AVAILABLE" },
            },
            writesApproved: true,
          },
        }),
      });
    },
  );
  await page.route(
    "**/api/projects/41/mockup/cleanup-session",
    async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const body = route.request().postDataJSON() as {
        operation: string;
        payload: Record<string, unknown>;
      };
      commands.push(body);
      if (body.operation === "RESTORE") {
        await new Promise((resolve) => setTimeout(resolve, 750));
        revision += 1;
        phase = "EMPTY";
        activeId = null;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            result: {
              sessionId: "10",
              revision,
              jobId: null,
              status: "EMPTY",
              activeCleanupVersionId: null,
              replayed: false,
            },
          }),
        });
        return;
      }
      expect(["GENERATE", "REFINE"]).toContain(body.operation);
      correction = body.operation === "REFINE";
      if (body.operation === "GENERATE" && commands.length === 4) {
        revision = 4;
        phase = "FAILED";
        generationJobId = "34";
        generationVersionId = "23";
        terminalFailure = "CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED";
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            result: {
              sessionId: "10",
              revision,
              jobId: generationJobId,
              status: "QUEUED",
              activeCleanupVersionId: null,
              replayed: false,
            },
          }),
        });
        return;
      }
      revision = correction ? 3 : 1;
      phase = correction ? "REFINE_QUEUED" : "GENERATE_QUEUED";
      generationJobId = correction ? "33" : "31";
      generationVersionId = correction ? "21" : "20";
      const queuedPhase = phase;
      const queuedVersionId = generationVersionId;
      const completion = deferred();
      completeQueuedJob = completion.resolve;
      void completion.promise.then(() => {
        if (phase !== queuedPhase || generationVersionId !== queuedVersionId) {
          return;
        }
        phase = "APPLIED";
        activeId = queuedVersionId;
        completeQueuedJob = null;
      });
      await new Promise((resolve) => setTimeout(resolve, 750));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          result: {
            sessionId: "10",
            revision,
            jobId: generationJobId,
            status: "QUEUED",
            activeCleanupVersionId: activeId,
            replayed: false,
          },
        }),
      });
    },
  );

  const initialReadGate = holdNextCleanupRead();
  await page.goto(`${baseUrl}/projects/41/mockups/new?signId=7`);
  const cleanup = page.getByRole("button", { name: "Cleanup", exact: true });
  await expect.poll(() => initialReadGate.started).toBe(true);
  await expect(cleanup).toBeEnabled({ timeout: 300 });
  await cleanup.click();
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toBeVisible();
  await expect.poll(() => commands.length).toBe(1);
  initialReadGate.release();
  await expect
    .poll(() => transientStatusReadFailures)
    .toBe(2, {
      timeout: 12_000,
    });
  await expect
    .poll(() => pendingStatusReads)
    .toBeGreaterThan(3, {
      timeout: 8_000,
    });
  await expect(
    page.getByText("Cleanup status could not be refreshed.", { exact: false }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(
    page.getByRole("img", { name: "Site photo for Main storefront" }),
  ).toHaveAttribute("src", new RegExp(originalB));
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toBeVisible();
  expect(commands.map((entry) => entry.operation)).toEqual(["GENERATE"]);
  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  expect(completeQueuedJob).not.toBeNull();
  completeQueuedJob?.();
  await expect.poll(() => activeId).toBe("20");
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toHaveCount(0);
  expect(commands.some((entry) => entry.operation === "APPLY")).toBe(false);
  expect(commands.map((entry) => entry.operation)).toEqual(["GENERATE"]);
  expect(commands[0]?.payload).toMatchObject({
    photoVersionId: "70",
    sessionId: null,
    expectedRevision: 0,
    correctionText: "",
  });
  expect(commands[0]?.payload).not.toHaveProperty("candidateId");
  expect(commands[0]?.payload).not.toHaveProperty("detectionJobId");
  await expect(
    page.getByRole("status", { name: "Cleanup image loading" }),
  ).toHaveCount(0, { timeout: 15_000 });
  await expect(
    page.getByRole("img", { name: "Before cleanup" }),
  ).toHaveAttribute("src", new RegExp(originalA));
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveAttribute("src", new RegExp(cleanedA));

  const reloadGate = holdNextCleanupRead();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(() => reloadGate.started).toBe(true);
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveAttribute("src", new RegExp(cleanedA));
  await expect(
    page.getByRole("slider", { name: "Before and after comparison" }),
  ).toHaveAttribute("aria-valuenow", "0");
  reloadGate.release();

  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(
    page.getByRole("img", { name: "Site photo for Main storefront" }),
  ).toHaveAttribute("src", new RegExp(originalB));
  const returnToAGate = holdNextCleanupRead();
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect.poll(() => returnToAGate.started).toBe(true);
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveAttribute("src", new RegExp(cleanedA));
  await expect(
    page.getByRole("slider", { name: "Before and after comparison" }),
  ).toHaveAttribute("aria-valuenow", "0");
  returnToAGate.release();

  await page.getByRole("button", { name: "Cleanup options" }).click();
  const dialog = page.getByRole("dialog", { name: "Automatic Cleanup" });
  await expect(dialog.getByText("Confirm the detected target")).toHaveCount(0);
  await dialog
    .getByRole("combobox", { name: "Automatic repair goal" })
    .selectOption("REPAIR_TEXTURE");
  await dialog
    .locator("#automatic-cleanup-note")
    .fill("Remove the red sign and remaining shadow");
  await dialog.getByRole("button", { name: "Repair automatically" }).click();
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toBeVisible();
  await expect.poll(() => commands.length).toBe(2);
  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  expect(completeQueuedJob).not.toBeNull();
  completeQueuedJob?.();
  await expect.poll(() => activeId).toBe("21");
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toHaveCount(0);
  expect(commands.some((entry) => entry.operation === "APPLY")).toBe(false);
  expect(commands.map((entry) => entry.operation)).toEqual([
    "GENERATE",
    "REFINE",
  ]);
  expect(commands[1]?.payload).toMatchObject({
    photoVersionId: "70",
    sessionId: "10",
    cleanupVersionId: "20",
    correctionGoal: "REPAIR_TEXTURE",
    correctionText: "Remove the red sign and remaining shadow",
  });
  expect(commands[1]?.payload).not.toHaveProperty("candidateId");
  expect(commands[1]?.payload).not.toHaveProperty("detectionJobId");
  await expect(
    page.getByRole("img", { name: "Before cleanup" }),
  ).toHaveAttribute("src", new RegExp(originalA));
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveAttribute("src", new RegExp(refinedA));
  await expect(
    page.getByRole("status", { name: "Cleanup image loading" }),
  ).toHaveCount(0);
  await expect(page.locator('[class*="imageLayers"]')).toHaveAttribute(
    "aria-hidden",
    "false",
  );
  expect(commands.some((entry) => entry.operation === "APPLY")).toBe(false);

  const restoreGate = holdNextCleanupRead();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect.poll(() => restoreGate.started).toBe(true);
  await expect(
    page.getByRole("img", { name: "After cleanup" }),
  ).toHaveAttribute("src", new RegExp(refinedA));
  await page.getByRole("button", { name: "Original", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: "Cleaned photo" })).toBeVisible();
  expect(commands.at(-1)?.operation).toBe("REFINE");
  await page.getByRole("menuitem", { name: "Original photo" }).click();
  await expect(
    page.getByRole("img", { name: "Site photo for Main storefront" }),
  ).toHaveAttribute("src", new RegExp(originalA), { timeout: 300 });
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toContainText("Restoring the original photo…");
  expect(commands.at(-1)?.operation).toBe("REFINE");
  restoreGate.release();
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toHaveCount(0);
  expect(commands.at(-1)?.operation).toBe("RESTORE");

  await cleanup.click();
  await expect.poll(() => commands.length).toBe(4);
  await expect(
    page.getByText(
      "The image service could not process this request because API billing is unavailable. Check the billing project, then try again. Your photo is unchanged.",
      { exact: true },
    ),
  ).toBeVisible({ timeout: 10_000 });
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("img", { name: "Before cleanup" }),
  ).toHaveAttribute("src", new RegExp(originalA));
  await expect(
    page.getByText("CLEANUP_PROVIDER_HTTP_PAYMENT_REQUIRED"),
  ).toHaveCount(0);
  expect(commands.map((entry) => entry.operation)).toEqual([
    "GENERATE",
    "REFINE",
    "RESTORE",
    "GENERATE",
  ]);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByText(
      "The image service could not process this request because API billing is unavailable. Check the billing project, then try again. Your photo is unchanged.",
      { exact: true },
    ),
  ).toHaveCount(0);
  expect(commands.map((entry) => entry.operation)).toEqual([
    "GENERATE",
    "REFINE",
    "RESTORE",
    "GENERATE",
  ]);
});

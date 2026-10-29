import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "playwright/test";
import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "41";
const signId = "7";
const photoVersionId = "70";
const originalHash = "a".repeat(64);
const otherPhotoHash = "b".repeat(64);
const jobId = "31";
type FixtureMode = "permanent-status-read-failure" | "terminal-job-failure";

async function installFailureFixture(page: Page, mode: FixtureMode) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=cleanup-local-ui-fixture",
  );

  const image = await readFile(
    "apps/web/public/landing/assets/storefront-before.png",
  );
  let postCount = 0;
  let targetReadCount = 0;
  const pendingReadsBeforeFailure = mode === "terminal-job-failure" ? 8 : 12;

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
  await page.route("**/api/projects/41/mockup", (route) =>
    route.fulfill({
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
                  id: photoVersionId,
                  cleanupSessionId: null,
                  activeCleanupVersionId: null,
                  content_hash: originalHash,
                  mime_type: "image/png",
                  width_pixels: 1536,
                  height_pixels: 1024,
                  created_at: "2026-10-24T00:00:00Z",
                },
                {
                  id: "71",
                  cleanupSessionId: null,
                  activeCleanupVersionId: null,
                  content_hash: otherPhotoHash,
                  mime_type: "image/png",
                  width_pixels: 1536,
                  height_pixels: 1024,
                  created_at: "2026-10-24T00:00:00Z",
                },
              ],
              measurements: [],
              artworks: [],
              cleanups: [],
              concepts: [],
            },
          ],
        },
        capabilities: { imageCleanup: { available: true, code: "AVAILABLE" } },
      }),
    }),
  );
  await page.route("**/api/projects/41/assets/*", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: image }),
  );
  await page.route(
    "**/api/projects/41/mockup/cleanup-session?**",
    async (route) => {
      const requestedPhotoId = new URL(route.request().url()).searchParams.get(
        "photoVersionId",
      );
      if (requestedPhotoId !== photoVersionId) {
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ workspace: emptyWorkspace(requestedPhotoId) }),
        });
      }
      targetReadCount += 1;
      if (
        mode === "permanent-status-read-failure" &&
        targetReadCount > pendingReadsBeforeFailure
      ) {
        return route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: { code: "CLEANUP_READ_FAILED", traceId: "fixture-trace" },
          }),
        });
      }
      const failed =
        mode === "terminal-job-failure" &&
        targetReadCount > pendingReadsBeforeFailure;
      const workspace = emptyWorkspace(photoVersionId);
      const pending = targetReadCount <= pendingReadsBeforeFailure;
      if (failed || pending) {
        workspace.session = {
          id: "10",
          revision: 1,
          status: failed ? "FAILED" : "GENERATING",
          baselinePhotoVersionId: photoVersionId,
          baselineContentHash: originalHash,
          baselineAssetUrl: `/api/projects/${projectId}/assets/${originalHash}`,
          activeCleanupVersionId: null,
          sourceCurrent: true,
        };
        workspace.jobs = [
          {
            id: jobId,
            sessionId: "10",
            operation: "GENERATE",
            status: failed ? "FAILED" : "RUNNING",
            sessionRevision: 1,
            cleanupVersionId: null,
            sourceCleanupVersionId: null,
            errorCode: failed ? "CLEANUP_PROVIDER_TIMEOUT" : null,
          },
        ];
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ workspace }),
      });
    },
  );
  await page.route(
    "**/api/projects/41/mockup/cleanup-session",
    async (route) => {
      if (route.request().method() === "POST") {
        postCount += 1;
        return route.abort();
      }
      return route.continue();
    },
  );
  return {
    postCount: () => postCount,
    statusReadCount: () => targetReadCount,
  };
}

type FixtureWorkspace = {
  projectId: string;
  organizationId: string;
  signId: string;
  photoVersionId: string | null;
  sourceCurrent: boolean;
  session: Record<string, unknown> | null;
  jobs: Array<Record<string, unknown>>;
  candidates: Array<Record<string, unknown>>;
  versions: Array<Record<string, unknown>>;
  capability: { available: boolean; code: string };
  operationCapabilities: {
    detect: { available: boolean; code: string };
    refine: { available: boolean; code: string };
  };
  writesApproved: boolean;
};

function emptyWorkspace(photoId: string | null): FixtureWorkspace {
  return {
    projectId,
    organizationId: "7",
    signId,
    photoVersionId: photoId,
    sourceCurrent: true,
    session: null,
    jobs: [],
    candidates: [],
    versions: [],
    capability: { available: true, code: "AVAILABLE" },
    operationCapabilities: {
      detect: { available: true, code: "AVAILABLE" },
      refine: { available: true, code: "AVAILABLE" },
    },
    writesApproved: true,
  };
}

async function openCleanup(page: Page) {
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
  );
  const photo = page.getByRole("button", {
    name: "View Main storefront, photo 1",
  });
  await expect(photo).toHaveAttribute("aria-pressed", "true");
  const displayedPhoto = page.locator(
    'img[alt="Site photo for Main storefront"], img[alt="After cleanup"]',
  );
  await expect(displayedPhoto).toHaveAttribute("src", new RegExp(originalHash));
  await expect(displayedPhoto).toHaveJSProperty("complete", true);
}

test("permanent status GET failures keep the original photo and refresh without resubmitting", async ({
  page,
}) => {
  test.setTimeout(45_000);
  const fixture = await installFailureFixture(
    page,
    "permanent-status-read-failure",
  );
  await page.clock.install({ time: new Date("2026-10-28T00:00:00Z") });
  await openCleanup(page);
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toBeVisible();
  await page.clock.runFor(240_000);
  expect(fixture.statusReadCount()).toBeGreaterThan(1);
  const statusError = page.getByRole("alert").filter({
    hasText:
      "Cleanup is taking longer than expected. Refresh status to check progress.",
  });
  await expect(statusError).toBeVisible();
  await expect(
    statusError.getByRole("button", { name: "Refresh status" }),
  ).toBeVisible();
  await expect(
    page.locator(
      'img[alt="Site photo for Main storefront"], img[alt="After cleanup"]',
    ),
  ).toHaveAttribute("src", new RegExp(originalHash));
  expect(fixture.postCount()).toBe(0);

  const readsBeforeRefresh = fixture.statusReadCount();
  await statusError.getByRole("button", { name: "Refresh status" }).click();
  await expect
    .poll(fixture.statusReadCount)
    .toBeGreaterThan(readsBeforeRefresh);
  await page.clock.runFor(240_000);
  await expect(statusError).toBeVisible();
  await statusError
    .getByRole("button", { name: "Dismiss Cleanup message" })
    .click();
  await expect(statusError).toHaveCount(0);
  expect(fixture.postCount()).toBe(0);
});

test("terminal Cleanup failure leaves the original photo and is not replayed after dismiss and reload", async ({
  page,
}) => {
  const fixture = await installFailureFixture(page, "terminal-job-failure");
  await page.clock.install({ time: new Date("2026-10-28T00:00:00Z") });
  await openCleanup(page);
  await expect(
    page.getByRole("status", { name: "Cleanup progress" }),
  ).toBeVisible();
  await page.clock.runFor(20_000);
  expect(fixture.statusReadCount()).toBeGreaterThan(0);
  const failure = page.getByRole("alert").filter({
    hasText: "Cleanup could not finish. Your current photo is unchanged.",
  });
  await expect(failure).toBeVisible();
  const original = page.locator(
    'img[alt="Site photo for Main storefront"], img[alt="After cleanup"]',
  );
  await expect(original).toHaveAttribute("src", new RegExp(originalHash));
  await expect(original).toHaveJSProperty("complete", true);
  await failure
    .getByRole("button", { name: "Dismiss Cleanup message" })
    .click();
  await expect(failure).toHaveCount(0);

  await page.reload();
  await expect(
    page.locator(
      'img[alt="Site photo for Main storefront"], img[alt="After cleanup"]',
    ),
  ).toHaveAttribute("src", new RegExp(originalHash));
  await expect(
    page.getByRole("alert").filter({ hasText: "Cleanup needs attention" }),
  ).toHaveCount(0);
  expect(fixture.postCount()).toBe(0);
});

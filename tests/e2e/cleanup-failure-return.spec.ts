import { readFile } from "node:fs/promises";
import { expect, test } from "playwright/test";
import { addCookieHeader, baseUrl } from "./helpers";

test("shows a job failure when returning to its photo after it failed in the background", async ({
  page,
}) => {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=cleanup-local-ui-fixture",
  );
  const image = await readFile(
    "apps/web/public/landing/assets/storefront-before.png",
  );
  const originalA = "a".repeat(64);
  const originalB = "b".repeat(64);
  const commands: Array<{ operation: string }> = [];
  let jobStatus: "QUEUED" | "FAILED" | null = null;

  await page.route("**/api/projects/41", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          project: {
            id: "41",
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
          signs: [{ id: "7", name: "Main storefront", placements: [] }],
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
          projectId: "41",
          organizationId: "7",
          signs: [
            {
              id: "7",
              name: "Main storefront",
              photos: [
                {
                  id: "70",
                  cleanupSessionId: null,
                  activeCleanupVersionId: null,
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
  await page.route("**/api/projects/41/mockup/cleanup-session?**", (route) => {
    const photoVersionId = new URL(route.request().url()).searchParams.get(
      "photoVersionId",
    );
    const hasJob = photoVersionId === "70" && jobStatus !== null;
    const session = hasJob
      ? {
          id: "10",
          revision: 1,
          status: jobStatus === "FAILED" ? "FAILED" : "GENERATING",
          baselinePhotoVersionId: "70",
          baselineContentHash: originalA,
          activeCleanupVersionId: null,
          sourceCurrent: true,
        }
      : null;
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          projectId: "41",
          organizationId: "7",
          signId: "7",
          photoVersionId,
          sourceCurrent: true,
          session,
          jobs: hasJob
            ? [
                {
                  id: "31",
                  sessionId: "10",
                  operation: "GENERATE",
                  status: jobStatus === "FAILED" ? "FAILED" : "RUNNING",
                  sessionRevision: 1,
                  cleanupVersionId: null,
                  errorCode:
                    jobStatus === "FAILED" ? "CLEANUP_PROVIDER_TIMEOUT" : null,
                },
              ]
            : [],
          candidates: [],
          versions: [],
          capability: { available: true, code: "AVAILABLE" },
          operationCapabilities: {
            detect: { available: true, code: "AVAILABLE" },
            refine: { available: true, code: "AVAILABLE" },
          },
          writesApproved: true,
        },
      }),
    });
  });
  await page.route(
    "**/api/projects/41/mockup/cleanup-session",
    async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const body = route.request().postDataJSON() as { operation: string };
      commands.push(body);
      jobStatus = "QUEUED";
      await route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({
          result: {
            sessionId: "10",
            revision: 1,
            jobId: "31",
            status: "GENERATING",
            activeCleanupVersionId: null,
            replayed: false,
          },
        }),
      });
    },
  );

  await page.goto(`${baseUrl}/projects/41/mockups/new?signId=7`);
  await page.getByRole("button", { name: "Cleanup", exact: true }).click();
  await expect.poll(() => commands.length).toBe(1);
  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(
    page.getByRole("img", { name: "Site photo for Main storefront" }),
  ).toHaveAttribute("src", new RegExp(originalB));

  jobStatus = "FAILED";
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(
    page.getByText(
      "Cleanup could not finish. Your current photo is unchanged.",
      {
        exact: true,
      },
    ),
  ).toBeVisible();
  expect(commands.map(({ operation }) => operation)).toEqual(["GENERATE"]);
});

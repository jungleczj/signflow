import { expect, test, type Page } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "42";
const signId = "8";
const photoA = "72";
const photoB = "73";
const imageAHash = "a".repeat(64);
const imageBHash = "b".repeat(64);
const artworkAHash = "c".repeat(64);
const artworkBHash = "d".repeat(64);

function svg(color: string): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${color}"/></svg>`,
  );
}

function artwork(id: string, photoVersionId: string, contentHash: string) {
  return {
    id,
    photo_version_id: photoVersionId,
    content_hash: contentHash,
    mime_type: "image/svg+xml",
    width_pixels: 200,
    height_pixels: 80,
    created_at: "2026-11-02T00:00:00Z",
  };
}

function multipartField(body: string, name: string): string | null {
  return (
    body.match(new RegExp(`name="${name}"\\r?\\n\\r?\\n([^\\r\\n]+)`))?.[1] ??
    null
  );
}

async function installFixture(page: Page) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=task40-photo-fixture",
  );
  const artworks = [
    artwork("13", photoA, artworkAHash),
    artwork("14", photoB, artworkBHash),
  ];
  const uploaded: Array<{ photoVersionId: string | null; mode: string | null }> = [];
  const generated: Record<string, unknown>[] = [];
  const images = new Map<string, Buffer>([
    [imageAHash, svg("#f97316")],
    [imageBHash, svg("#0ea5e9")],
    [artworkAHash, svg("#7c3aed")],
    [artworkBHash, svg("#16a34a")],
  ]);

  await page.route(`**/api/projects/${projectId}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          project: {
            id: projectId,
            organization_id: "7",
            client_name: "Task 40 fixture",
            name: "New installation",
            notes: "",
            origin: "MANUAL",
            current_milestone: "details_complete",
            version: 1,
          },
          signs: [{ id: signId, name: "Main storefront", pin_label: "S8" }],
          sites: [],
          contacts: [],
          surveyors: [],
          maps: [],
          opportunityLinks: [],
          stageEvents: [],
        },
      }),
    }),
  );
  await page.route(`**/api/projects/${projectId}/mockup`, (route) =>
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
                  id: photoA,
                  cleanupSessionId: null,
                  activeCleanupVersionId: null,
                  content_hash: imageAHash,
                  mime_type: "image/svg+xml",
                  width_pixels: 400,
                  height_pixels: 300,
                  created_at: "2026-11-02T00:00:00Z",
                },
                {
                  id: photoB,
                  cleanupSessionId: null,
                  activeCleanupVersionId: null,
                  content_hash: imageBHash,
                  mime_type: "image/svg+xml",
                  width_pixels: 400,
                  height_pixels: 300,
                  created_at: "2026-11-02T00:01:00Z",
                },
              ],
              measurements: [],
              artworks,
              cleanups: [],
              concepts: [],
            },
          ],
        },
        capabilities: { imageCleanup: { available: true, code: "AVAILABLE" } },
      }),
    }),
  );
  await page.route(`**/api/projects/${projectId}/mockup/cleanup-session?**`, (route) => {
    const photoVersionId = new URL(route.request().url()).searchParams.get("photoVersionId");
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: {
          projectId,
          organizationId: "7",
          signId,
          photoVersionId,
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
        },
      }),
    });
  });
  await page.route(`**/api/projects/${projectId}/mockup/generation*`, (route) => {
    if (route.request().method() === "POST") {
      generated.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({
        status: 202,
        contentType: "application/json",
        body: JSON.stringify({ jobId: "99", status: "QUEUED", traceId: "task40-fixture" }),
      });
    }
    const jobId = new URL(route.request().url()).searchParams.get("jobId");
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        job: jobId
          ? {
              id: jobId,
              status: "QUEUED",
              cleanupVersionId: null,
              dayUrl: null,
              nightUrl: null,
              errorCode: null,
            }
          : null,
        traceId: "task40-fixture",
      }),
    });
  });
  await page.route("**/api/projects/project-assets", (route) => {
    const body = route.request().postData() ?? "";
    const photoVersionId = multipartField(body, "photoVersionId");
    const mode = multipartField(body, "mode");
    uploaded.push({ photoVersionId, mode });
    const id = String(15 + uploaded.length);
    const contentHash = (uploaded.length === 1 ? "e" : "f").repeat(64);
    images.set(contentHash, svg("#e11d48"));
    if (mode === "replace") {
      for (let index = artworks.length - 1; index >= 0; index -= 1) {
        if (artworks[index]?.photo_version_id === photoVersionId) artworks.splice(index, 1);
      }
    }
    artworks.unshift(artwork(id, photoVersionId ?? photoA, contentHash));
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ assetVersionId: id }),
    });
  });
  await page.route(`**/api/projects/${projectId}/assets/*`, (route) => {
    const hash = new URL(route.request().url()).pathname.split("/").at(-1) ?? "";
    const body = images.get(hash);
    return route.fulfill({
      status: body ? 200 : 404,
      contentType: body ? "image/svg+xml" : "application/json",
      body: body ?? JSON.stringify({ code: "TASK40_ASSET_NOT_FOUND" }),
    });
  });
  return { uploaded, generated };
}

async function openEditor(page: Page) {
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`);
  await expect(page.getByRole("button", { name: "View Main storefront, photo 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
}

test("raw photo generation sends only the selected photo, its artwork and a null Cleanup version", async ({ page }) => {
  const { generated } = await installFixture(page);
  await openEditor(page);
  const preview = page.locator('section[aria-label="Photo for Main storefront"] img[alt^="2D artwork preview"]');
  await expect(preview).toHaveAttribute("src", new RegExp(artworkAHash));

  await page.getByRole("button", { name: "View Main storefront, photo 2" }).click();
  await expect(preview).toHaveAttribute("src", new RegExp(artworkBHash));
  await expect(preview).not.toHaveAttribute("src", new RegExp(artworkAHash));
  await page.getByRole("button", { name: "View Main storefront, photo 1" }).click();
  await expect(preview).toHaveAttribute("src", new RegExp(artworkAHash));

  await page.getByRole("button", { name: "Generate Mockup" }).click();
  await expect.poll(() => generated.length).toBe(1);
  expect(generated[0]).toMatchObject({
    signId,
    photoVersionId: photoA,
    cleanupVersionId: null,
    artworkVersionId: "13",
  });
});

test("Upload Artwork replaces only the selected photo and Add another appends there", async ({ page }) => {
  const { uploaded } = await installFixture(page);
  await openEditor(page);
  const artworkInputs = page.locator('section[aria-label="Composition"] input[type="file"]');
  const file = {
    name: "new-logo.svg",
    mimeType: "image/svg+xml",
    buffer: svg("#a855f7"),
  };
  await artworkInputs.first().setInputFiles(file);
  await expect.poll(() => uploaded.length).toBe(1);
  expect(uploaded[0]).toEqual({ photoVersionId: photoA, mode: "replace" });
  await expect(page.locator('section[aria-label="Photo for Main storefront"] img[alt^="2D artwork preview"]')).toHaveCount(1);

  await artworkInputs.nth(1).setInputFiles(file);
  await expect.poll(() => uploaded.length).toBe(2);
  expect(uploaded[1]).toEqual({ photoVersionId: photoA, mode: "append" });
  await expect(page.locator('section[aria-label="Photo for Main storefront"] img[alt^="2D artwork preview"]')).toHaveCount(2);

  await page.getByRole("button", { name: "View Main storefront, photo 2" }).click();
  await expect(page.locator('section[aria-label="Photo for Main storefront"] img[alt^="2D artwork preview"]')).toHaveAttribute("src", new RegExp(artworkBHash));
});

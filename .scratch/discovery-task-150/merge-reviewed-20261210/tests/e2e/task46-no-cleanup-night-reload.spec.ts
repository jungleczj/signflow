import { expect, test } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "42";
const signId = "8";
const photoId = "72";
const jobId = "18";
const originalHash = "a".repeat(64);
const artworkHash = "b".repeat(64);
const dayHash = "c".repeat(64);
const nightHash = "d".repeat(64);

function image(color: string): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${color}"/></svg>`,
  );
}

for (const scenario of [
  {
    candidate: false,
    prior: true,
    title: "restores a saved no-Cleanup mockup",
  },
  {
    candidate: true,
    prior: true,
    title: "preserves the saved mockup during review and publishes on approval",
  },
  {
    candidate: true,
    prior: false,
    title:
      "hides the first mockup during review and updates upstream counts on approval",
  },
]) {
  const { candidate, prior } = scenario;
  test(`Task 46 ${scenario.title} and switches to NIGHT after reload`, async ({
    page,
  }) => {
    await addCookieHeader(
      page.context(),
      "sb-cqgahycxekkmjgowwldo-auth-token.0=task46-no-cleanup-fixture",
    );
    const candidateId = "19";
    const candidateDayHash = "e".repeat(64),
      candidateNightHash = "f".repeat(64);
    const expectedDayHash = dayHash,
      expectedNightHash = nightHash;
    let approved = false;
    const requestedAssets: string[] = [];
    const generationReads: string[] = [];
    const blockedWrites: string[] = [];
    const images = new Map([
      [originalHash, image("#f5f5f4")],
      [artworkHash, image("#64748b")],
      [dayHash, image("#facc15")],
      [nightHash, image("#1e3a8a")],
      [candidateDayHash, image("#86efac")],
      [candidateNightHash, image("#dc2626")],
    ]);

    await page.context().route("**/api/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== "GET") {
        blockedWrites.push(`${request.method()} ${url.pathname}`);
        await route.fulfill({ status: 405, body: "Fixture is read only" });
        return;
      }
      if (url.pathname === `/api/projects/${projectId}`) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            workspace: {
              project: {
                id: projectId,
                organization_id: "7",
                client_name: "Task 46 fixture",
                name: "Empty storefront",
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
        });
        return;
      }
      if (url.pathname === `/api/projects/${projectId}/mockup`) {
        await route.fulfill({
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
                      id: photoId,
                      cleanupSessionId: null,
                      activeCleanupVersionId: null,
                      content_hash: originalHash,
                      mime_type: "image/svg+xml",
                      width_pixels: 400,
                      height_pixels: 300,
                      created_at: "2026-11-06T00:00:00Z",
                    },
                  ],
                  measurements: [],
                  artworks: [
                    {
                      id: "13",
                      photo_version_id: photoId,
                      content_hash: artworkHash,
                      mime_type: "image/svg+xml",
                      width_pixels: 200,
                      height_pixels: 80,
                      created_at: "2026-11-06T00:01:00Z",
                    },
                  ],
                  cleanups: [],
                  concepts: [],
                  generatedMockups: [
                    {
                      photoVersionId: photoId,
                      activeCleanupVersionId: null,
                      latestJobId: candidate ? candidateId : jobId,
                      latestStatus:
                        candidate && !approved ? "MANUAL_REVIEW" : "SUCCEEDED",
                      latestCreatedAt: "2026-11-06T00:02:00Z",
                      currentJobId: approved
                        ? candidateId
                        : prior
                          ? jobId
                          : null,
                      currentCleanupVersionId: null,
                      currentAt: "2026-11-06T00:02:00Z",
                      dayAsset:
                        approved || prior
                          ? {
                              contentHash: approved
                                ? candidateDayHash
                                : dayHash,
                              mimeType: "image/svg+xml",
                              widthPixels: 400,
                              heightPixels: 300,
                              createdAt: "2026-11-06T00:02:00Z",
                            }
                          : null,
                      nightAsset:
                        approved || prior
                          ? {
                              contentHash: approved
                                ? candidateNightHash
                                : nightHash,
                              mimeType: "image/svg+xml",
                              widthPixels: 400,
                              heightPixels: 300,
                              createdAt: "2026-11-06T00:02:00Z",
                            }
                          : null,
                    },
                  ],
                },
              ],
            },
            capabilities: {
              imageCleanup: { available: true, code: "AVAILABLE" },
            },
          }),
        });
        return;
      }
      if (
        url.pathname === `/api/projects/${projectId}/mockup/cleanup-session`
      ) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            workspace: {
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
              writesApproved: false,
            },
          }),
        });
        return;
      }
      if (url.pathname === `/api/projects/${projectId}/mockup/generation`) {
        generationReads.push(url.search);
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            // The photo-scoped GET is deliberately empty, as observed in Task 46.
            job:
              candidate &&
              (url.searchParams.get("jobId") === candidateId ||
                (approved &&
                  url.searchParams.get("photoVersionId") === photoId))
                ? {
                    id: candidateId,
                    status: approved ? "SUCCEEDED" : "MANUAL_REVIEW",
                    cleanupVersionId: null,
                    dayUrl: `/api/projects/${projectId}/assets/${candidateDayHash}`,
                    nightUrl: `/api/projects/${projectId}/assets/${candidateNightHash}`,
                    nightView: true,
                    artworkVersionId: "13",
                    errorCode: approved
                      ? null
                      : "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
                  }
                : url.searchParams.get("jobId") === jobId
                  ? {
                      id: jobId,
                      status: "SUCCEEDED",
                      cleanupVersionId: null,
                      dayUrl: `/api/projects/${projectId}/assets/${dayHash}`,
                      nightUrl: `/api/projects/${projectId}/assets/${nightHash}`,
                      nightView: true,
                      artworkVersionId: "13",
                      errorCode: null,
                    }
                  : null,
            traceId: "task46-fixture",
          }),
        });
        return;
      }
      const assetHash = url.pathname.match(
        new RegExp(`^/api/projects/${projectId}/assets/([a-f0-9]{64})$`),
      )?.[1];
      if (assetHash) requestedAssets.push(assetHash);
      const asset = assetHash ? images.get(assetHash) : undefined;
      await route.fulfill({
        status: asset ? 200 : 404,
        contentType: asset ? "image/svg+xml" : "application/json",
        body:
          asset ?? JSON.stringify({ code: "TASK46_FIXTURE_ROUTE_NOT_FOUND" }),
      });
    });

    await page.goto(
      `${baseUrl}/projects/${projectId}/mockups/new?signId=${signId}`,
    );
    const mode = page.getByRole("group", { name: "Mockup preview mode" });
    const after = page.locator('img[alt="After cleanup"]');
    if (prior) {
      await expect(mode.getByRole("button", { name: "Night" })).toBeEnabled();
      await expect(after).toHaveAttribute("src", new RegExp(expectedNightHash));
      await expect(after).toHaveJSProperty("naturalWidth", 400);

      await mode.getByRole("button", { name: "Day" }).click();
      await expect(after).toHaveAttribute("src", new RegExp(expectedDayHash));
      await expect(after).toHaveJSProperty("naturalWidth", 400);
      await page.reload();
      await expect(after).toHaveAttribute("src", new RegExp(expectedNightHash));
      await expect(after).toHaveJSProperty("naturalWidth", 400);
      await mode.getByRole("button", { name: "Day" }).click();
      await expect(after).toHaveAttribute("src", new RegExp(expectedDayHash));
      await mode.getByRole("button", { name: "Night" }).click();
      await expect(after).toHaveAttribute("src", new RegExp(expectedNightHash));
      await expect(after).toHaveJSProperty("naturalWidth", 400);
      expect(
        generationReads.filter(
          (query) => new URLSearchParams(query).get("jobId") === jobId,
        ).length,
      ).toBeGreaterThanOrEqual(2);
    } else {
      await expect(mode.getByRole("button", { name: "Night" })).toBeDisabled();
      await expect(after).toHaveAttribute("src", new RegExp(originalHash));
      await expect(after).toHaveJSProperty("naturalWidth", 400);
      await page.reload();
      await expect(after).toHaveAttribute("src", new RegExp(originalHash));
      await expect(
        page.getByRole("button", { name: "Adjust 3D sign position and size" }),
      ).toHaveCount(0);
    }
    if (candidate) {
      const enlarge = page.getByRole("button", {
        name: "Open enlarged photo",
        exact: true,
      });
      await enlarge.focus();
      await expect(enlarge).toBeFocused();
      await enlarge.press("Enter");
      await expect(
        page.getByAltText(`After image, ${prior ? "night" : "day"} view`, {
          exact: true,
        }),
      ).toHaveAttribute("src", new RegExp(prior ? nightHash : originalHash));
      await page
        .getByRole("button", { name: "Close enlarged photo", exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: "Save reviewed mockup", exact: true }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: /^Review (DAY|NIGHT) candidate$/ }),
      ).toHaveCount(0);
      expect(
        generationReads.some(
          (query) => new URLSearchParams(query).get("jobId") === candidateId,
        ),
      ).toBe(true);
      expect(requestedAssets).not.toContain(candidateDayHash);
      expect(requestedAssets).not.toContain(candidateNightHash);

      const overview = await page.context().newPage();
      await overview.goto(`${baseUrl}/projects/${projectId}`);
      const preview = overview
        .locator("#mockups")
        .getByRole("img", { name: "Main storefront day mockup" });
      if (prior) {
        await expect(preview).toHaveAttribute("src", new RegExp(dayHash));
        await expect(overview.locator("#mockups")).not.toContainText(
          "Mockup needs review",
        );
      } else {
        await expect(preview).toHaveCount(0);
        await expect(overview.locator("#mockups")).toContainText(
          "No rendered mockup yet",
        );
        await expect(
          overview.locator("#site-survey .reference-survey-pills"),
        ).toContainText("0 mockups");
      }
      await page.bringToFront();
      approved = true;
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(after).toHaveAttribute(
        "src",
        new RegExp(candidateNightHash),
      );
      await expect(preview).toHaveAttribute(
        "src",
        new RegExp(candidateDayHash),
      );
      await expect(
        overview.locator("#site-survey .reference-survey-pills"),
      ).toContainText("1 mockup");
      await expect(
        page.getByText(
          prior ? "New mockup needs review" : "Mockup needs review",
          { exact: true },
        ),
      ).toHaveCount(0);
      await page.reload();
      await expect(after).toHaveAttribute(
        "src",
        new RegExp(candidateNightHash),
      );
      await overview.close();
    }
    expect(blockedWrites).toEqual([]);
  });
}

import { readFile } from "node:fs/promises";
import { expect, test } from "playwright/test";

import { openSurveyStatusFixture } from "./fixtures/survey-status";
import { baseUrl } from "./helpers";

for (const dimensionKind of ["WIDTH", "HEIGHT"] as const) {
  test(`the Survey stage and Project overview follow current core ${dimensionKind} photo detail while the mockup projection is stale`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await openSurveyStatusFixture(page, {
      signs: 1,
      checked: ["facade_type", "power_source", "width"],
    });
    const image = await readFile(
      ".scratch/project-detail-reference/neutral-satellite-map.png",
    );
    let projectionReady = false;
    let detailHasCoreMeasurement = true;
    await page.route("**/api/projects/41/assets/**", (route) =>
      route.fulfill({ contentType: "image/png", body: image }),
    );
    await page.route("**/api/projects/41/mockup", (route) =>
      route.fulfill({
        json: {
          workspace: {
            projectId: "41",
            organizationId: "7",
            signs: [
              {
                id: "8",
                name: "Fixture Sign 1",
                photos: [
                  {
                    id: "100",
                    originalPhotoVersionId: "100",
                    content_hash: "b".repeat(64),
                    mime_type: "image/png",
                    width_pixels: 1200,
                    height_pixels: 800,
                    created_at: "2026-10-06T00:00:00.000Z",
                  },
                ],
                measurements: projectionReady
                  ? [
                      {
                        id: "200",
                        photo_version_id: "100",
                        accuracy: "CALIBRATION_REVIEW_REQUIRED",
                        pixels_per_inch: 10,
                        real_length_inches: 120,
                        verification_error_percent: null,
                        dimensionKind,
                        coreMeasurement: true,
                        created_at: "2026-10-06T00:01:00.000Z",
                      },
                    ]
                  : [],
                artworks: [],
                cleanups: [],
                concepts: [],
              },
            ],
          },
        },
      }),
    );
    await page.route("**/api/projects/41/survey-photos/100", (route) =>
      route.fulfill({
        json: {
          workspace: {
            projectId: "41",
            signs: [
              {
                photos: [
                  {
                    id: "101",
                    originalPhotoVersionId: "100",
                    stateVersion: 2,
                    signId: "8",
                    original: { contentHash: "b".repeat(64) },
                    current: { contentHash: "c".repeat(64) },
                    enhancementComparison: null,
                    facadeDirection: null,
                    note: "",
                    measurements: detailHasCoreMeasurement
                      ? [
                          {
                            key: "11111111-1111-4111-8111-111111111111",
                            dimensionKind,
                            startX: 0.1,
                            startY: 0.2,
                            endX: 0.8,
                            endY: 0.2,
                            realLengthInches: 120,
                            coreMeasurement: true,
                            note: "",
                          },
                        ]
                      : [],
                  },
                ],
              },
            ],
          },
        },
      }),
    );

    await page.goto(`${baseUrl}/projects/41?stage=details`);
    const surveyStage = page.locator(".project-stage-item").nth(1);
    const mockupStage = page.locator(".project-stage-item").nth(2);
    await expect(surveyStage.locator(".project-stage-copy small")).toHaveText(
      "Survey complete",
    );
    await expect(surveyStage.locator(".project-stage-circle")).toHaveText("✓");
    await expect(mockupStage.locator(".project-stage-copy small")).toHaveText(
      "No concepts yet",
    );
    await expect(mockupStage.locator("button").first()).toHaveClass(
      /stage-current/,
    );
    await expect(
      page.locator("#site-survey .reference-status-line strong"),
    ).toHaveText("Survey complete");
    await expect(
      page.locator("#site-survey .reference-completion-ring"),
    ).toHaveText("4/4");
    await expect(
      page.locator("#site-survey .reference-survey-pills"),
    ).toContainText("Signs 1/1");
    await expect(
      page.locator("#site-survey .reference-section-actions .primary"),
    ).toHaveText("View Survey Results");
    await expect(
      page.locator(
        "#site-survey [data-testid='survey-add-measurement-prompt']",
      ),
    ).toHaveCount(0);

    projectionReady = true;
    detailHasCoreMeasurement = false;
    await page.reload();
    await expect(surveyStage.locator(".project-stage-copy small")).toHaveText(
      "Survey in progress",
    );
    await expect(mockupStage.locator(".project-stage-copy small")).toHaveText(
      "Complete survey first",
    );
    await expect(mockupStage.locator("button").first()).toHaveClass(
      /stage-upcoming/,
    );
    await expect(
      page.locator("#site-survey .reference-status-line strong"),
    ).toHaveText("Survey in progress");
    await expect(
      page.locator("#site-survey .reference-completion-ring"),
    ).toHaveText("3/4");
    await expect(
      page.locator("#site-survey .reference-survey-pills"),
    ).toContainText("Signs 0/1");
    await expect(
      page.locator("#site-survey .reference-section-actions .primary"),
    ).toHaveText("Continue Survey");
    await expect(
      page.locator(
        "#site-survey [data-testid='survey-add-measurement-prompt']",
      ),
    ).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}

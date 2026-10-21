import { mkdir, readFile } from "node:fs/promises";
import { expect, test, type Page } from "playwright/test";
import { addCookieHeader, baseUrl } from "./helpers";

const projectId = "41";
const evidenceDir = ".scratch/project-survey-reference";
const signs = [
  {
    id: "8",
    name: "North fascia",
    pinLabel: "F1",
    color: "#22C55E",
    shape: "WALL",
  },
  {
    id: "19",
    name: "South monument",
    pinLabel: "M7",
    color: "#3B82F6",
    shape: "MONUMENT",
  },
] as const;
const savedMeasurementKey = "00000000-0000-4000-8000-000000000501";

async function drawMeasurementLine(page: Page): Promise<void> {
  const plane = page.getByTestId("survey-photo-image-plane");
  await expect(plane).toBeVisible();
  const box = await plane.boundingBox();
  if (!box) throw new Error("Measurement photo plane has no bounding box.");
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5, {
    steps: 8,
  });
  await page.mouse.up();
}

async function routeSavedMeasurement(
  page: Page,
): Promise<Array<Record<string, unknown>>> {
  const actions: Array<Record<string, unknown>> = [];
  let measurementPresent = true;
  await page.route(`**/api/projects/${projectId}/assets/**`, (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><path d="M0 0h100v100H0z"/></svg>',
    }),
  );
  await page.route(
    `**/api/projects/${projectId}/survey-photos/301`,
    async (route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        actions.push(body);
        if (body.action === "REMOVE_MEASUREMENT") measurementPresent = false;
        await route.fulfill({ json: { result: { stateVersion: 2 } } });
        return;
      }
      await route.fulfill({
        json: {
          workspace: {
            projectId,
            signs: [
              {
                photos: [
                  {
                    id: "301",
                    originalPhotoVersionId: "301",
                    signId: "19",
                    stateVersion: 1,
                    facadeDirection: null,
                    note: "",
                    current: { contentHash: "a".repeat(64) },
                    original: { contentHash: "a".repeat(64) },
                    measurements: measurementPresent
                      ? [
                          {
                            id: "501",
                            key: savedMeasurementKey,
                            startX: 0.25,
                            startY: 0.5,
                            endX: 0.75,
                            endY: 0.5,
                            dimensionKind: "WIDTH",
                            realLengthInches: 120,
                            coreMeasurement: true,
                            note: "Storefront width",
                          },
                        ]
                      : [],
                  },
                ],
              },
            ],
          },
        },
      });
    },
  );
  return actions;
}

async function openSurvey(
  page: Page,
  withPhoto: boolean | "multiple" | "four" = false,
  reviewRequired = false,
  coreDimension: "WIDTH" | "HEIGHT" = "WIDTH",
): Promise<string[]> {
  const uploadedSigns: string[] = [];
  const photoOwners: Record<string, string> = {
    "301": "19",
    "302": "19",
    "303": "19",
    "304": "19",
  };
  const photoVersions: Record<string, number> = {
    "301": 1,
    "302": 1,
    "303": 1,
    "304": 1,
  };
  const photoNotes: Record<string, string> = {
    "301": "",
    "302": "",
    "303": "",
    "304": "",
  };
  const photoDirections: Record<string, string | null> = {
    "301": null,
    "302": null,
    "303": null,
    "304": null,
  };
  const removedPhotos = new Set<string>();
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=survey-reference-local-fixture",
  );
  await page.route("**/api/**", (route) =>
    route.fulfill({ json: { items: [] } }),
  );
  await page.route("**/api/projects/project-assets", async (route) => {
    const body = route.request().postDataBuffer()?.toString() ?? "";
    const signId = body.match(/name="signId"\r\n\r\n([^\r]+)/)?.[1];
    expect(body).toContain('name="projectId"\r\n\r\n41');
    expect(body).toContain('name="kind"\r\n\r\nPHOTO');
    expect(route.request().headers()["idempotency-key"]).toBeTruthy();
    expect(signId).toBeTruthy();
    uploadedSigns.push(signId!);
    photoOwners["301"] = signId!;
    await route.fulfill({ status: 201, json: { assetVersionId: "301" } });
  });
  await page.route(
    `**/api/projects/${projectId}/survey-photos/*`,
    async (route) => {
      const originalId = route.request().url().split("/").at(-1)!;
      const method = route.request().method();
      if (method === "PATCH") {
        const body = route.request().postDataJSON() as {
          patch: {
            signId?: string;
            facadeDirection?: string | null;
            note?: string;
            removed?: boolean;
          };
        };
        if (body.patch.signId) photoOwners[originalId] = body.patch.signId;
        if (body.patch.facadeDirection !== undefined)
          photoDirections[originalId] = body.patch.facadeDirection;
        if (body.patch.note !== undefined)
          photoNotes[originalId] = body.patch.note;
        if (body.patch.removed) removedPhotos.add(originalId);
        photoVersions[originalId] += 1;
        await route.fulfill({
          json: { result: { stateVersion: photoVersions[originalId] } },
        });
        return;
      }
      await route.fulfill({
        json: {
          workspace: {
            projectId,
            signs: [
              {
                photos: [
                  {
                    id: originalId,
                    originalPhotoVersionId: originalId,
                    stateVersion: photoVersions[originalId],
                    signId: photoOwners[originalId],
                    facadeDirection: photoDirections[originalId],
                    note: photoNotes[originalId],
                    current: {
                      contentHash: (originalId === "304"
                        ? "d"
                        : originalId === "303"
                          ? "c"
                          : originalId === "302"
                            ? "b"
                            : "a"
                      ).repeat(64),
                    },
                    original: {
                      contentHash: (originalId === "304"
                        ? "d"
                        : originalId === "303"
                          ? "c"
                          : originalId === "302"
                            ? "b"
                            : "a"
                      ).repeat(64),
                    },
                    measurements:
                      reviewRequired && originalId === "301"
                        ? [
                            {
                              id: "401",
                              key: savedMeasurementKey,
                              startX: 0.25,
                              startY: 0.5,
                              endX: 0.75,
                              endY: 0.5,
                              dimensionKind: coreDimension,
                              realLengthInches:
                                coreDimension === "HEIGHT" ? 33 : 12,
                              coreMeasurement: true,
                              note: "Storefront reference",
                            },
                            {
                              id: "402",
                              key: "00000000-0000-4000-8000-000000000502",
                              startX: 0.5,
                              startY: 0.25,
                              endX: 0.5,
                              endY: 0.75,
                              dimensionKind: "HEIGHT",
                              realLengthInches: 36,
                              coreMeasurement: false,
                              note: "Storefront height",
                            },
                          ]
                        : [],
                  },
                ],
              },
            ],
          },
        },
      });
    },
  );
  await page.route("https://www.google.com/maps/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<html><body>Local map surface</body></html>",
    }),
  );
  await page.route(`**/api/projects/${projectId}/assets/**`, (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==",
        "base64",
      ),
    }),
  );
  await page.route(`**/api/projects/${projectId}`, (route) =>
    route.fulfill({
      json: {
        workspace: {
          project: {
            id: projectId,
            organization_id: "7",
            client_name: "Survey Fixture Client",
            name: "Survey Fixture Project",
            origin: "MANUAL",
            current_milestone: "details_complete",
            version: 1,
          },
          sites: [
            {
              id: "1",
              address_line_1: "100 Congress Avenue",
              city: "Austin",
              region: "TX",
              postal_code: "78701",
            },
          ],
          maps: [{ id: "1", label: "Satellite map", map_type: "SATELLITE" }],
          signs: signs.map((sign) => ({
            id: sign.id,
            organization_id: "7",
            name: sign.name,
            color: sign.color,
            pin_shape: sign.shape,
            pin_label: sign.pinLabel,
            border: true,
            placements: [{ id: sign.id, map_id: "1", x: 0.3, y: 0.6 }],
          })),
          contacts: [],
          surveyors: [],
          opportunityLinks: [],
          stageEvents: [],
        },
      },
    }),
  );
  // Intentionally reverse the asset response: Sign details must join by id, not array index.
  await page.route(`**/api/projects/${projectId}/mockup`, (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId,
          organizationId: "7",
          signs: [...signs].reverse().map((sign) => ({
            id: sign.id,
            name: sign.name,
            photos: (withPhoto === "four"
              ? ["301", "302", "303", "304"]
              : withPhoto === "multiple"
                ? ["301", "302"]
                : withPhoto || uploadedSigns.length
                  ? ["301"]
                  : []
            )
              .filter(
                (id) => photoOwners[id] === sign.id && !removedPhotos.has(id),
              )
              .map((id) => ({
                id,
                originalPhotoVersionId: id,
                content_hash: (id === "304"
                  ? "d"
                  : id === "303"
                    ? "c"
                    : id === "302"
                      ? "b"
                      : "a"
                ).repeat(64),
                mime_type: "image/png",
                width_pixels: 1,
                height_pixels: 1,
                created_at: "2026-10-03T00:00:00.000Z",
              })),
            measurements:
              reviewRequired &&
              photoOwners["301"] === sign.id &&
              !removedPhotos.has("301")
                ? [
                    {
                      id: "401",
                      photo_version_id: "301",
                      accuracy: "CALIBRATION_REVIEW_REQUIRED",
                      pixels_per_inch: 1,
                      real_length_inches: 12,
                      verification_error_percent: 0,
                      dimensionKind: coreDimension,
                      coreMeasurement: true,
                      created_at: "2026-10-03T00:00:00.000Z",
                    },
                  ]
                : [],
            artworks: [],
            cleanups: [],
            concepts: [],
          })),
        },
      },
    }),
  );
  await page.goto(`${baseUrl}/projects/${projectId}`);
  const continueSurvey = page.locator(
    "#site-survey .reference-section-actions .button.primary",
  );
  await expect(continueSurvey).toHaveText("Continue Survey");
  await continueSurvey.click();
  await expect(page.getByTestId("project-survey-drilldown")).toBeVisible();
  await expect(page).toHaveURL(/stage=survey/);
  return uploadedSigns;
}

const localPhoto = {
  name: "survey.png",
  mimeType: "image/png",
  buffer: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==",
    "base64",
  ),
};

test("Sign uploads use the existing command and re-read the saved photo", async ({
  page,
}) => {
  const uploadedSigns = await openSurvey(page);
  await page
    .getByLabel("Choose photos for South monument", { exact: true })
    .setInputFiles(localPhoto);
  await expect(
    page.getByRole("heading", { name: "Photos (1)", exact: true }),
  ).toBeVisible();
  expect(uploadedSigns).toEqual(["19"]);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Photos (1)", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: /South monument photo 1/i }).click();
  const photoDetail = page.getByRole("dialog", { name: /photo/i });
  await expect(photoDetail).toBeVisible();
  await photoDetail.getByRole("button", { name: "Add Measurement" }).click();
  await expect(page.getByTestId("survey-photo-immersive-editor")).toBeVisible();
  await expect(page).toHaveURL(/\/survey-photos\/301\/edit\?mode=measure/);
  await page.reload();
  await expect(page.getByTestId("survey-measurement-line")).toHaveCount(0);
});

test("a Survey thumbnail previews its exact saved photo and opens measurement for that photo", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSurvey(page, "multiple");
  const secondPhoto = page.getByRole("button", {
    name: /South monument photo 2/i,
  });
  await secondPhoto.click();

  const detail = page.getByRole("dialog", { name: /photo/i });
  await expect(detail).toBeVisible();
  await expect(detail).toContainText("South monument");
  await expect(detail.locator("img")).toHaveAttribute(
    "src",
    new RegExp("b{64}"),
  );
  await expect(
    detail.getByRole("radiogroup", { name: "Assigned sign" }),
  ).toBeVisible();
  await expect(detail.getByRole("button", { name: "Square Up" })).toBeEnabled();
  await expect(
    detail.getByRole("button", { name: "Enhance Photo" }),
  ).toBeEnabled();

  await mkdir(".scratch/survey-photo-dialog", { recursive: true });
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(detail).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, `photo dialog overflow at ${width}x${height}`).toBe(0);
    await detail.screenshot({
      path: `.scratch/survey-photo-dialog/dialog-${width}x${height}.png`,
    });
  }
  expect(errors).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();
  await expect(secondPhoto).toBeFocused();

  await secondPhoto.click();
  await detail.getByRole("button", { name: "Add Measurement" }).click();
  await expect(page).toHaveURL(
    /\/projects\/41\/survey-photos\/302\/edit\?mode=measure/,
  );
  const editor = page.getByTestId("survey-photo-immersive-editor");
  await expect(editor).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Add a measurement" }),
  ).toHaveCount(0);
  await expect(editor.locator("img")).toHaveAttribute(
    "src",
    new RegExp("b{64}"),
  );
});

test("current saved measurements overlay the thumbnail and photo detail at their normalized points", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSurvey(page, true, true);

  const thumbnail = page.getByRole("button", {
    name: "Open South monument photo 1",
  });
  await expect(thumbnail).toHaveAttribute(
    "aria-label",
    "Open South monument photo 1, measurement saved",
  );
  await expect(
    thumbnail.getByTestId("survey-add-measurement-prompt"),
  ).toHaveCount(0);
  const thumbnailOverlay = thumbnail.getByTestId(
    "survey-saved-measurement-overlay",
  );
  await expect(thumbnailOverlay).toHaveAttribute(
    "aria-label",
    "2 saved measurements",
  );
  const thumbnailLine = thumbnailOverlay
    .getByTestId("survey-saved-measurement-line")
    .nth(0);
  await expect(
    thumbnail.getByText("Width · 12 in", { exact: true }),
  ).toBeVisible();
  await expect(
    thumbnail.getByText("Height · 36 in", { exact: true }),
  ).toBeVisible();
  await expect(thumbnailLine).toHaveAttribute("x1", "25%");
  await expect(thumbnailLine).toHaveAttribute("y1", "50%");
  await expect(thumbnailLine).toHaveAttribute("x2", "75%");
  await expect(thumbnailLine).toHaveAttribute("y2", "50%");

  await thumbnail.click();
  const detail = page.getByRole("dialog", { name: "Survey photo 1" });
  const detailOverlay = detail.getByTestId("survey-saved-measurement-overlay");
  await expect(detailOverlay).toHaveAttribute(
    "aria-label",
    "2 saved measurements",
  );
  await expect(
    detailOverlay.getByTestId("survey-saved-measurement-line"),
  ).toHaveCount(2);
  await expect(detail.getByText("12 in", { exact: true })).toBeVisible();
  await expect(detail.getByText("36 in", { exact: true })).toBeVisible();

  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(detailOverlay).toBeVisible();
    await expect(
      detailOverlay.getByTestId("survey-saved-measurement-line"),
    ).toHaveCount(2);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
  }
});

test("a stale photo detail cannot prompt for a measurement already confirmed by the current workspace", async ({
  page,
}) => {
  await openSurvey(page, true);
  let detailFresh = false;
  await page.route(`**/api/projects/${projectId}/mockup`, (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId,
          organizationId: "7",
          signs: [...signs].reverse().map((sign) => ({
            id: sign.id,
            name: sign.name,
            photos:
              sign.id === "19"
                ? [
                    {
                      id: "302",
                      originalPhotoVersionId: "301",
                      content_hash: "b".repeat(64),
                      mime_type: "image/png",
                      width_pixels: 100,
                      height_pixels: 100,
                      created_at: "2026-10-08T00:00:00.000Z",
                    },
                  ]
                : [],
            measurements:
              sign.id === "19"
                ? [
                    {
                      id: "402",
                      photo_version_id: "302",
                      accuracy: "CALIBRATION_REVIEW_REQUIRED",
                      pixels_per_inch: 1,
                      real_length_inches: 48,
                      verification_error_percent: null,
                      dimensionKind: "WIDTH",
                      coreMeasurement: true,
                      created_at: "2026-10-08T00:00:00.000Z",
                    },
                  ]
                : [],
            artworks: [],
            cleanups: [],
            concepts: [],
          })),
        },
      },
    }),
  );
  await page.route(`**/api/projects/${projectId}/survey-photos/301`, (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId,
          signs: [
            {
              photos: [
                {
                  id: detailFresh ? "302" : "301",
                  originalPhotoVersionId: "301",
                  stateVersion: detailFresh ? 2 : 1,
                  signId: "19",
                  facadeDirection: null,
                  note: "",
                  current: {
                    contentHash: (detailFresh ? "b" : "a").repeat(64),
                  },
                  original: { contentHash: "a".repeat(64) },
                  measurements: detailFresh
                    ? [
                        {
                          id: "403",
                          key: savedMeasurementKey,
                          startX: 0.25,
                          startY: 0.5,
                          endX: 0.75,
                          endY: 0.5,
                          dimensionKind: "WIDTH",
                          realLengthInches: 48,
                          coreMeasurement: true,
                          note: "Current width",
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
  await page.reload();

  const thumbnail = page.getByRole("button", {
    name: /Open South monument photo 1/,
  });
  await expect(
    page
      .getByTestId("survey-sign-card")
      .and(page.locator('[data-sign-id="19"]')),
  ).toContainText("Ready");
  await expect(thumbnail).toHaveAttribute(
    "aria-label",
    "Open South monument photo 1, measurement saved",
  );
  await expect(
    thumbnail.getByTestId("survey-add-measurement-prompt"),
  ).toHaveCount(0);

  detailFresh = true;
  await thumbnail.click();
  await expect(
    thumbnail.getByTestId("survey-saved-measurement-line"),
  ).toHaveCount(1);
  await expect(
    thumbnail.getByText("Width · 48 in", { exact: true }),
  ).toBeVisible();
  await expect(
    thumbnail.getByTestId("survey-add-measurement-prompt"),
  ).toHaveCount(0);
});

test("a newer current photo detail wins over a stale thumbnail projection after measurement replacement", async ({
  page,
}) => {
  await openSurvey(page, true);
  await page.route(`**/api/projects/${projectId}/survey-photos/301`, (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId,
          signs: [
            {
              photos: [
                {
                  id: "302",
                  originalPhotoVersionId: "301",
                  stateVersion: 3,
                  signId: "19",
                  facadeDirection: null,
                  note: "",
                  current: { contentHash: "b".repeat(64) },
                  original: { contentHash: "a".repeat(64) },
                  measurements: [
                    {
                      id: "403",
                      key: savedMeasurementKey,
                      startX: 0.2,
                      startY: 0.45,
                      endX: 0.8,
                      endY: 0.45,
                      dimensionKind: "WIDTH",
                      realLengthInches: 48,
                      coreMeasurement: true,
                      note: "Replaced storefront reference",
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    }),
  );
  await page.reload();

  const thumbnail = page.getByRole("button", {
    name: /Open South monument photo 1/,
  });
  await expect(thumbnail).toHaveAttribute(
    "aria-label",
    "Open South monument photo 1, measurement saved",
  );
  await expect(thumbnail.locator("img")).toHaveAttribute(
    "src",
    new RegExp("b{64}"),
  );
  await expect(
    thumbnail.getByTestId("survey-add-measurement-prompt"),
  ).toHaveCount(0);
  await expect(
    thumbnail.getByTestId("survey-saved-measurement-line"),
  ).toHaveCount(1);
  await expect(
    thumbnail.getByText("Width · 48 in", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByTestId("survey-sign-card")
      .and(page.locator('[data-sign-id="19"]')),
  ).toContainText("Ready");
  await expect(page.getByText("Ready Signs").locator("..")).toContainText(
    "1/2",
  );
});

test("saving, replacing, and deleting a measurement refreshes overlays and Survey readiness", async ({
  page,
}) => {
  await openSurvey(page, true);
  const measurementPhoto = await readFile(
    "apps/web/public/project-assets/sign-waterdrop-mask.png",
  );
  await page.route(`**/api/projects/${projectId}/assets/**`, (route) =>
    route.fulfill({
      contentType: "image/png",
      body: measurementPhoto,
    }),
  );
  let stateVersion = 1;
  let measurement: null | {
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    realLengthInches: number;
    coreMeasurement: boolean;
  } = null;

  await page.route(
    `**/api/projects/${projectId}/survey-photos/301`,
    async (route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as {
          action: string;
          input: Record<string, unknown> & {
            start?: { x: number; y: number };
            end?: { x: number; y: number };
            length?: number;
            core?: boolean;
          };
        };
        stateVersion += 1;
        if (body.action === "REMOVE_MEASUREMENT") {
          measurement = null;
        } else if (body.action === "SAVE_MEASUREMENT") {
          measurement = {
            startX: body.input.start!.x,
            startY: body.input.start!.y,
            endX: body.input.end!.x,
            endY: body.input.end!.y,
            realLengthInches: body.input.length!,
            coreMeasurement: body.input.core === true,
          };
        }
        await route.fulfill({ json: { result: { stateVersion } } });
        return;
      }
      await route.fulfill({
        json: {
          workspace: {
            projectId,
            signs: [
              {
                photos: [
                  {
                    id: "301",
                    originalPhotoVersionId: "301",
                    stateVersion,
                    signId: "19",
                    facadeDirection: null,
                    note: "",
                    current: { contentHash: "a".repeat(64) },
                    original: { contentHash: "a".repeat(64) },
                    measurements: measurement
                      ? [
                          {
                            id: "401",
                            key: savedMeasurementKey,
                            ...measurement,
                            dimensionKind: "WIDTH",
                            note: "Storefront reference",
                          },
                        ]
                      : [],
                  },
                ],
              },
            ],
          },
        },
      });
    },
  );
  await page.route(`**/api/projects/${projectId}/mockup`, async (route) => {
    await route.fulfill({
      json: {
        workspace: {
          projectId,
          organizationId: "7",
          signs: [...signs].reverse().map((sign) => ({
            id: sign.id,
            name: sign.name,
            photos:
              sign.id === "19"
                ? [
                    {
                      id: "301",
                      originalPhotoVersionId: "301",
                      content_hash: "a".repeat(64),
                      mime_type: "image/png",
                      width_pixels: 1,
                      height_pixels: 1,
                      created_at: "2026-10-03T00:00:00.000Z",
                    },
                  ]
                : [],
            measurements:
              sign.id === "19" && measurement
                ? [
                    {
                      id: "401",
                      photo_version_id: "301",
                      accuracy: measurement.coreMeasurement
                        ? "FIELD_CALIBRATED"
                        : "VISUAL_ONLY",
                      pixels_per_inch: 1,
                      real_length_inches: measurement.realLengthInches,
                      verification_error_percent: 0,
                      dimensionKind: "WIDTH",
                      coreMeasurement: measurement.coreMeasurement,
                      created_at: "2026-10-03T00:00:00.000Z",
                    },
                  ]
                : [],
            artworks: [],
            cleanups: [],
            concepts: [],
          })),
        },
      },
    });
  });
  await page.reload();

  const card = page
    .getByTestId("survey-sign-card")
    .and(page.locator('[data-sign-id="19"]'));
  const openPhoto = page.getByRole("button", {
    name: "Open South monument photo 1",
  });
  await expect(card).toContainText("Needs calibration");
  await expect(openPhoto).toHaveAttribute(
    "aria-label",
    "Open South monument photo 1, Add measurement",
  );
  await expect(
    openPhoto.getByTestId("survey-add-measurement-prompt"),
  ).toHaveText("Add measurement");
  await expect(
    openPhoto.getByTestId("survey-saved-measurement-overlay"),
  ).toHaveCount(0);
  await openPhoto.click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Add Measurement" })
    .click();
  let editor = page.getByTestId("survey-photo-immersive-editor");
  await expect(editor.getByTestId("survey-measurement-line")).toHaveCount(0);
  await drawMeasurementLine(page);
  await editor
    .getByRole("button", { name: /End of measurement line/ })
    .press("ArrowRight");
  await editor.getByRole("button", { name: "Edit size" }).click();
  await editor.getByLabel("Measured length (in)").fill("12");
  await expect(editor.getByLabel("Core Measurement")).not.toBeChecked();
  await editor.getByLabel("Core Measurement").check();
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor.getByText("Saved measurements (1)")).toBeVisible();
  await editor.getByRole("button", { name: "Done" }).click();

  await expect(card).toContainText("Ready");
  await expect(page.getByText("Ready Signs").locator("..")).toContainText(
    "1/2",
  );
  await expect(openPhoto).toHaveAttribute(
    "aria-label",
    "Open South monument photo 1, measurement saved",
  );
  await expect(
    openPhoto.getByTestId("survey-add-measurement-prompt"),
  ).toHaveCount(0);
  await expect(
    openPhoto.getByTestId("survey-saved-measurement-line"),
  ).toHaveCount(1);
  let detail = page.getByRole("dialog", { name: "Survey photo 1" });
  await expect(detail.getByTestId("survey-saved-measurement-line")).toHaveCount(
    1,
  );
  await expect(detail.getByText("12 in", { exact: true })).toBeVisible();

  await detail.getByRole("button", { name: "Add Measurement" }).click();
  editor = page.getByTestId("survey-photo-immersive-editor");
  await editor.getByText("Saved measurements (1)").click();
  await editor.getByRole("button", { name: "Width · 12 in" }).click();
  await editor.getByLabel("Measured length (in)").fill("24");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await editor.getByText("Saved measurements (1)").click();
  await expect(
    editor.getByRole("button", { name: "Width · 24 in" }),
  ).toBeVisible();
  await editor.getByRole("button", { name: "Done" }).click();

  detail = page.getByRole("dialog", { name: "Survey photo 1" });
  await expect(detail.getByTestId("survey-saved-measurement-line")).toHaveCount(
    1,
  );
  await expect(detail.getByText("24 in", { exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "Add Measurement" }).click();
  editor = page.getByTestId("survey-photo-immersive-editor");
  await editor.getByText("Saved measurements (1)").click();
  await editor.getByRole("button", { name: "Width · 24 in" }).click();
  await editor.getByRole("button", { name: "Remove measurement" }).click();
  await editor.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(editor.getByText("Saved measurements (1)")).toHaveCount(0);
  await editor.getByRole("button", { name: "Done" }).click();

  await expect(card).toContainText("Needs calibration");
  await expect(page.getByText("Ready Signs").locator("..")).toContainText(
    "0/2",
  );
  await expect(openPhoto).toHaveAttribute(
    "aria-label",
    "Open South monument photo 1, Add measurement",
  );
  await expect(
    openPhoto.getByTestId("survey-saved-measurement-overlay"),
  ).toHaveCount(0);
  await expect(
    openPhoto.getByTestId("survey-add-measurement-prompt"),
  ).toHaveText("Add measurement");
  detail = page.getByRole("dialog", { name: "Survey photo 1" });
  await expect(
    detail.getByTestId("survey-saved-measurement-overlay"),
  ).toHaveCount(0);
  await expect(
    detail.getByRole("region", { name: "Saved measurements" }),
  ).toHaveCount(0);
});

test("a measurement from a superseded photo version is absent from the current thumbnail and detail", async ({
  page,
}) => {
  await openSurvey(page, true);
  await page.route(`**/api/projects/${projectId}/mockup`, (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId,
          organizationId: "7",
          signs: [...signs].reverse().map((sign) => ({
            id: sign.id,
            name: sign.name,
            photos:
              sign.id === "19"
                ? [
                    {
                      id: "302",
                      originalPhotoVersionId: "301",
                      content_hash: "b".repeat(64),
                      mime_type: "image/png",
                      width_pixels: 1,
                      height_pixels: 1,
                      created_at: "2026-10-03T00:00:00.000Z",
                    },
                  ]
                : [],
            measurements:
              sign.id === "19"
                ? [
                    {
                      id: "401",
                      photo_version_id: "301",
                      accuracy: "FIELD_CALIBRATED",
                      pixels_per_inch: 1,
                      real_length_inches: 12,
                      verification_error_percent: 0,
                      created_at: "2026-10-03T00:00:00.000Z",
                    },
                  ]
                : [],
            artworks: [],
            cleanups: [],
            concepts: [],
          })),
        },
      },
    }),
  );
  await page.route(`**/api/projects/${projectId}/survey-photos/301`, (route) =>
    route.fulfill({
      json: {
        workspace: {
          projectId,
          signs: [
            {
              photos: [
                {
                  id: "301",
                  originalPhotoVersionId: "301",
                  stateVersion: 1,
                  signId: "19",
                  facadeDirection: null,
                  note: "",
                  current: { contentHash: "a".repeat(64) },
                  original: { contentHash: "a".repeat(64) },
                  measurements: [
                    {
                      id: "401",
                      key: savedMeasurementKey,
                      startX: 0.25,
                      startY: 0.5,
                      endX: 0.75,
                      endY: 0.5,
                      dimensionKind: "WIDTH",
                      realLengthInches: 12,
                      coreMeasurement: true,
                      note: "Historical line",
                    },
                  ],
                },
              ],
            },
          ],
        },
      },
    }),
  );
  await page.reload();

  const currentThumbnail = page.getByRole("button", {
    name: "Open South monument photo 1",
  });
  await expect(
    currentThumbnail.getByTestId("survey-saved-measurement-overlay"),
  ).toHaveCount(0);
  await expect(
    currentThumbnail.getByTestId("survey-add-measurement-prompt"),
  ).toHaveText("Add measurement");
  const card = page
    .getByTestId("survey-sign-card")
    .and(page.locator('[data-sign-id="19"]'));
  await expect(card).toContainText("Needs calibration");
  await currentThumbnail.click();
  await expect(
    page
      .getByRole("dialog", { name: "Survey photo 1" })
      .getByTestId("survey-saved-measurement-overlay"),
  ).toHaveCount(0);
});

test("Square Up crop draws a draggable rectangle, supports keyboard refinement, and applies the selected bounds", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSurvey(page, true);
  const submitted: Array<Record<string, unknown>> = [];
  await page.route(`**/api/projects/${projectId}/survey-photos/*`, (route) => {
    if (route.request().method() === "POST") {
      submitted.push(route.request().postDataJSON() as Record<string, unknown>);
      return route.fulfill({ json: { result: { stateVersion: 2 } } });
    }
    return route.fallback();
  });
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Square Up" })
    .click();
  const editor = page.getByTestId("survey-photo-immersive-editor");
  await expect(page).toHaveURL(/\/survey-photos\/301\/edit\?mode=square/);
  await editor
    .getByRole("group", { name: "Square Up tools" })
    .getByRole("button", { name: /Crop/ })
    .click();
  const selection = editor.getByRole("group", { name: "Crop selection" });
  await expect(selection).toBeVisible();
  const bounds = await selection.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(
    bounds!.x + bounds!.width * 0.2,
    bounds!.y + bounds!.height * 0.2,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds!.x + bounds!.width * 0.8,
    bounds!.y + bounds!.height * 0.7,
    { steps: 8 },
  );
  await page.mouse.up();
  await expect(selection).toHaveCSS("width", /.+px/);
  const croppedBox = await selection.boundingBox();
  expect(croppedBox!.width).toBeLessThan(bounds!.width * 0.7);
  expect(croppedBox!.height).toBeLessThan(bounds!.height * 0.6);
  await selection.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  const cropStyle = await selection.getAttribute("style");
  expect(cropStyle).toContain("left: 21%");
  expect(cropStyle).toContain("height: 51%");
  await editor.getByRole("button", { name: "Apply" }).click();
  await expect.poll(() => submitted.length).toBe(1);
  expect(submitted[0]).toMatchObject({
    action: "PROCESS",
    input: {
      operation: "SQUARE_UP",
      transform: {
        crop: { left: 0.21, top: 0.2, right: 0.81, bottom: 0.71 },
      },
    },
  });
});

test("editor Back returns to photo details without adding a history loop", async ({
  page,
}) => {
  await openSurvey(page, true);
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Square Up" })
    .click();
  const editor = page.getByTestId("survey-photo-immersive-editor");
  await expect(editor).toBeVisible();

  await editor.getByRole("button", { name: "Back to photo details" }).click();
  await expect(
    page.getByRole("dialog", { name: "Survey photo 1" }),
  ).toBeVisible();
  await page.goBack();

  await expect(editor).toHaveCount(0);
  await expect(page).not.toHaveURL(/\/survey-photos\/301\/edit/);
});

test("a saved measurement remains the selected record after Cancel and Edit size", async ({
  page,
}) => {
  await openSurvey(page, true);
  const actions = await routeSavedMeasurement(page);
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Add Measurement" })
    .click();
  const editor = page.getByTestId("survey-photo-immersive-editor");

  await editor.getByText("Saved measurements (1)").click();
  await editor.getByRole("button", { name: "Width · 120 in" }).click();
  await editor.getByRole("button", { name: "Cancel" }).click();
  await editor.getByRole("button", { name: "Edit size" }).click();

  await expect(editor.getByLabel("Measured length (in)")).toHaveValue("120");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(() => actions.length).toBe(1);
  expect(actions[0]).toMatchObject({
    action: "SAVE_MEASUREMENT",
    input: { replacesMeasurementId: savedMeasurementKey },
  });
});

test("a saved measurement line can be selected and its endpoint dragged before saving a replacement", async ({
  page,
}) => {
  await openSurvey(page, true);
  const actions = await routeSavedMeasurement(page);
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Add Measurement" })
    .click();
  const editor = page.getByTestId("survey-photo-immersive-editor");
  await expect(editor.getByTestId("survey-measurement-line")).toHaveCount(0);
  await editor
    .getByRole("button", { name: /Select width measurement line 120 inches/ })
    .click();
  await expect(editor.getByTestId("survey-measurement-line")).toBeVisible();

  const plane = editor.getByTestId("survey-photo-image-plane");
  const box = await plane.boundingBox();
  const start = await editor
    .getByRole("button", { name: /Start of measurement line/ })
    .boundingBox();
  if (!box || !start)
    throw new Error("Saved measurement has no draggable endpoint.");
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.5, {
    steps: 8,
  });
  await page.mouse.up();
  await editor.getByRole("button", { name: "Edit size" }).click();
  await editor.getByRole("button", { name: "Save", exact: true }).click();

  await expect.poll(() => actions.length).toBe(1);
  expect(actions[0]).toMatchObject({
    action: "SAVE_MEASUREMENT",
    input: { replacesMeasurementId: savedMeasurementKey },
  });
  const saved = (actions[0].input ?? {}) as {
    start?: { x?: number; y?: number };
  };
  expect(saved.start?.x).toBeCloseTo(0.15, 1);
  expect(saved.start?.y).toBeCloseTo(0.5, 1);
});

test("deleting a selected saved measurement confirms and calls the existing remove action", async ({
  page,
}) => {
  await openSurvey(page, true);
  const actions = await routeSavedMeasurement(page);
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Add Measurement" })
    .click();
  const editor = page.getByTestId("survey-photo-immersive-editor");

  await editor.getByText("Saved measurements (1)").click();
  await editor.getByRole("button", { name: "Width · 120 in" }).click();
  await editor.getByRole("button", { name: "Cancel" }).click();
  await editor.getByRole("button", { name: "Delete line" }).click();

  await expect(
    editor.getByText("Remove this saved measurement?"),
  ).toBeVisible();
  await editor.getByRole("button", { name: "Remove", exact: true }).click();
  await expect.poll(() => actions.length).toBe(1);
  expect(actions[0]).toEqual({
    expectedVersion: 1,
    action: "REMOVE_MEASUREMENT",
    input: { measurementId: savedMeasurementKey },
  });
});

test("Square Up success opens a modal prompt, constrains focus, and restores the trigger", async ({
  page,
}) => {
  await openSurvey(page, true);
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Square Up" })
    .click();
  const editor = page.getByTestId("survey-photo-immersive-editor");
  const apply = editor.getByRole("button", { name: "Apply" });
  await apply.click();

  const prompt = page.getByRole("dialog", { name: "Add a measurement" });
  await expect(prompt).toBeVisible();
  await expect(
    prompt.getByRole("button", { name: "Add measurement line" }),
  ).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(prompt.getByRole("button", { name: "No thanks" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(prompt).toBeHidden();
  await expect(apply).toBeFocused();
});

test("Reset restores the source image after an applied Square Up crop", async ({
  page,
}) => {
  await openSurvey(page, true);
  const actions: Array<Record<string, unknown>> = [];
  await page.route(
    `**/api/projects/${projectId}/survey-photos/301`,
    async (route) => {
      if (route.request().method() === "POST") {
        actions.push(route.request().postDataJSON() as Record<string, unknown>);
        await route.fulfill({ json: { result: { stateVersion: 3 } } });
        return;
      }
      await route.fulfill({
        json: {
          workspace: {
            projectId,
            signs: [
              {
                photos: [
                  {
                    id: actions.length ? "301" : "302",
                    originalPhotoVersionId: "301",
                    signId: "19",
                    stateVersion: actions.length ? 3 : 2,
                    facadeDirection: null,
                    note: "",
                    current: {
                      kind: actions.length ? "ORIGINAL" : "SQUARE_UP",
                      contentHash: (actions.length ? "a" : "b").repeat(64),
                    },
                    original: { contentHash: "a".repeat(64) },
                    measurements: [],
                  },
                ],
              },
            ],
          },
        },
      });
    },
  );
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Square Up" })
    .click();

  const editor = page.getByTestId("survey-photo-immersive-editor");
  await editor.getByRole("button", { name: "Reset", exact: true }).click();
  await expect.poll(() => actions.length).toBe(1);
  expect(actions[0]).toMatchObject({
    action: "RESTORE_SQUARE_UP",
    expectedVersion: 2,
  });
  await expect(editor.locator("img")).toHaveAttribute(
    "src",
    new RegExp(`assets/${"a".repeat(64)}`),
  );
});

test("unauthenticated editor redirect keeps the requested query mode", async ({
  page,
}) => {
  await page.context().clearCookies();
  await page.goto(`${baseUrl}/projects/41/survey-photos/301/edit?mode=square`);

  await expect(page).toHaveURL(
    `${baseUrl}/login?next=%2Fprojects%2F41%2Fsurvey-photos%2F301%2Fedit%3Fmode%3Dsquare`,
    { timeout: 15_000 },
  );
  await expect(
    page.getByRole("heading", { name: "Sign in to SignFlow" }),
  ).toBeVisible();
});

test("Square Up and Add Measurement keep their image overlays visible at five viewports", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSurvey(page, true);
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Square Up" })
    .click();
  const square = page.getByTestId("survey-photo-immersive-editor");
  await square
    .getByRole("group", { name: "Square Up tools" })
    .getByRole("button", { name: /Crop/ })
    .click();
  await mkdir(".scratch/survey-photo-dialog", { recursive: true });
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(
      square.getByRole("group", { name: "Crop selection" }),
    ).toBeVisible();
    await expect(
      square.getByRole("group", { name: "Square Up tools" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
    await square.screenshot({
      path: `.scratch/survey-photo-dialog/square-up-crop-${width}x${height}.png`,
    });
  }
  await square.getByRole("button", { name: "Back to photo details" }).click();
  await expect(
    page.getByRole("dialog", { name: "Survey photo 1" }),
  ).toBeVisible();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Add Measurement" })
    .click();
  const measurement = page.getByTestId("survey-photo-immersive-editor");
  await expect(measurement.getByTestId("survey-measurement-line")).toHaveCount(
    0,
  );
  await drawMeasurementLine(page);
  const line = measurement.getByTestId("survey-measurement-line");
  await expect(line).toHaveCSS("background-color", "rgb(22, 132, 255)");
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(line).toBeVisible();
    await expect
      .poll(async () => {
        const start = await measurement
          .getByRole("button", { name: /Start of measurement line/ })
          .boundingBox();
        const end = await measurement
          .getByRole("button", { name: /End of measurement line/ })
          .boundingBox();
        const segment = await line.boundingBox();
        if (!start || !end || !segment || segment.width <= 60) return false;
        return (
          Math.abs(start.x + start.width / 2 - segment.x) < 3 &&
          Math.abs(end.x + end.width / 2 - segment.x - segment.width) < 3
        );
      })
      .toBe(true);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
    await measurement.screenshot({
      path: `.scratch/survey-photo-dialog/measurement-line-${width}x${height}.png`,
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await measurement
    .getByRole("button", { name: /End of measurement line/ })
    .press("ArrowRight");
  await measurement.getByRole("button", { name: "Edit size" }).click();
  await expect(
    measurement.getByRole("heading", { name: "Edit Measurement" }),
  ).toBeVisible();
  await measurement.screenshot({
    path: ".scratch/survey-photo-dialog/measurement-form-1440x900.png",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(measurement.getByLabel("Measured length (in)")).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBe(0);
  await measurement.screenshot({
    path: ".scratch/survey-photo-dialog/measurement-form-390x844.png",
  });
});

test("Enhance compares saved before and after bytes and Restore survives refresh", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSurvey(page, true);
  let enhanced = false;
  const actions: string[] = [];
  await page.route(
    `**/api/projects/${projectId}/survey-photos/*`,
    async (route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as { action: string };
        actions.push(body.action);
        enhanced = body.action === "PROCESS";
        await route.fulfill({
          json: { result: { stateVersion: actions.length + 1 } },
        });
        return;
      }
      await route.fulfill({
        json: {
          workspace: {
            projectId,
            signs: [
              {
                photos: [
                  {
                    id: enhanced ? "401" : "301",
                    originalPhotoVersionId: "301",
                    signId: "19",
                    stateVersion: actions.length + 1,
                    facadeDirection: null,
                    note: "",
                    current: {
                      contentHash: (enhanced ? "c" : "a").repeat(64),
                      kind: enhanced ? "ENHANCE" : null,
                    },
                    original: { contentHash: "a".repeat(64) },
                    measurements: [],
                    enhancementComparison: enhanced
                      ? {
                          beforeContentHash: "a".repeat(64),
                          afterContentHash: "c".repeat(64),
                        }
                      : null,
                  },
                ],
              },
            ],
          },
        },
      });
    },
  );

  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  await page
    .getByRole("dialog", { name: "Survey photo 1" })
    .getByRole("button", { name: "Enhance Photo" })
    .click();
  const editor = page.getByTestId("survey-photo-immersive-editor");
  await expect(page).toHaveURL(/\/survey-photos\/301\/edit\?mode=enhance/);
  await expect(editor.getByRole("button", { name: "Restore" })).toBeDisabled();
  await editor.getByRole("button", { name: "Enhance Photo" }).click();
  await expect(
    editor.getByRole("img", { name: "Before enhancement" }),
  ).toHaveAttribute("src", new RegExp("a{64}"));
  await expect(
    editor.getByRole("img", { name: "After enhancement" }),
  ).toHaveAttribute("src", new RegExp("c{64}"));
  const slider = editor.getByRole("slider", {
    name: "Before and after enhancement comparison",
  });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "51");
  await page.reload();
  await expect(slider).toBeVisible();
  await expect(editor.getByRole("button", { name: "Restore" })).toBeEnabled();
  await mkdir(".scratch/survey-photo-dialog", { recursive: true });
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(slider).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBe(0);
    await editor.screenshot({
      path: `.scratch/survey-photo-dialog/enhance-compare-${width}x${height}.png`,
    });
  }
  await editor.getByRole("button", { name: "Restore" }).click();
  await expect(slider).toHaveCount(0);
  await expect(editor.getByRole("button", { name: "Restore" })).toBeDisabled();
  expect(actions).toEqual(["PROCESS", "RESTORE_ENHANCEMENT"]);
});

test("moving and removing a photo refreshes each Sign and Project Details from saved state", async ({
  page,
}) => {
  await openSurvey(page, true);
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  const detail = page.getByRole("dialog", { name: "Survey photo 1" });
  await detail.getByRole("radio", { name: /North fascia/ }).click();
  await expect(
    detail.getByRole("radio", { name: /North fascia/ }),
  ).toBeChecked();
  await expect(
    page
      .getByTestId("survey-sign-card")
      .and(page.locator('[data-sign-id="8"]')),
  ).toContainText("1 photo");
  await expect(
    page
      .getByTestId("survey-sign-card")
      .and(page.locator('[data-sign-id="19"]')),
  ).toContainText("0 photos");
  await detail
    .getByRole("button", { name: "Remove photo", exact: true })
    .click();
  await detail
    .getByRole("group", { name: "Confirm photo removal" })
    .getByRole("button", { name: "Remove photo" })
    .click();
  await expect(page.getByRole("heading", { name: "Photos (0)" })).toBeVisible();
  await page.getByRole("button", { name: "Back to Project" }).click();
  await expect(page.locator("#site-survey")).toContainText("0 photos");
  await expect(page.locator("#site-survey")).toContainText("Signs 0/2");
});

test("a failed photo mutation shows the server error and keeps the saved value", async ({
  page,
}) => {
  await openSurvey(page, true);
  await page.route(`**/api/projects/${projectId}/survey-photos/*`, (route) => {
    if (route.request().method() === "PATCH")
      return route.fulfill({
        status: 503,
        json: { code: "PHOTO_UPDATE_UNAVAILABLE", traceId: "survey-fixture" },
      });
    return route.fallback();
  });
  await page
    .getByRole("button", { name: "Open South monument photo 1" })
    .click();
  const detail = page.getByRole("dialog", { name: "Survey photo 1" });
  const north = detail.getByRole("button", { name: "N", exact: true });
  await north.click();
  await expect(detail.getByRole("alert")).toContainText(
    "PHOTO_UPDATE_UNAVAILABLE",
  );
  await expect(north).toHaveAttribute("aria-pressed", "false");
});

test("a current core Width is Survey-ready even when downstream calibration review remains", async ({
  page,
}) => {
  await openSurvey(page, true, true);
  await expect(
    page
      .getByTestId("survey-sign-card")
      .and(page.locator('[data-sign-id="19"]')),
  ).toContainText("Ready");
  await expect(
    page.getByRole("button", { name: "Back to Project" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Back to Project" }).click();
  await expect(page.locator("#site-survey")).toContainText("Signs 1/2");
  await expect(page.locator("#site-survey")).not.toContainText(
    "independent measurement review",
  );
  const overviewThumbnail = page
    .locator("#site-survey .reference-survey-photos figure")
    .first();
  await expect(
    overviewThumbnail.getByTestId("survey-saved-measurement-line"),
  ).toHaveCount(2);
  await expect(
    overviewThumbnail.getByText("Width · 12 in", { exact: true }),
  ).toBeVisible();
  await expect(
    overviewThumbnail.getByText("Height · 36 in", { exact: true }),
  ).toBeVisible();
  await expect(
    overviewThumbnail.getByTestId("survey-add-measurement-prompt"),
  ).toHaveCount(0);
});

test("a saved core Height line removes Add measurement and updates Survey readiness", async ({
  page,
}) => {
  await openSurvey(page, true, true, "HEIGHT");
  const card = page
    .getByTestId("survey-sign-card")
    .and(page.locator('[data-sign-id="19"]'));
  const thumbnail = card.getByRole("button", {
    name: /Open South monument photo 1/,
  });
  await expect(thumbnail).toHaveAttribute(
    "aria-label",
    "Open South monument photo 1, measurement saved",
  );
  await expect(thumbnail.getByText("Height · 33 in")).toBeVisible();
  await expect(
    thumbnail.getByTestId("survey-add-measurement-prompt"),
  ).toHaveCount(0);
  await expect(card).toContainText("Ready");
  await expect(page.getByText("Ready Signs").locator("..")).toContainText(
    "1/2",
  );
  await thumbnail.click();
  const detail = page.getByRole("dialog", { name: "Survey photo 1" });
  await expect(detail).toContainText("Field calibrated");
  await expect(detail.getByTestId("survey-saved-measurement-line")).toHaveCount(
    2,
  );
  await detail.getByRole("button", { name: "Close survey photo" }).click();
  await page.getByRole("button", { name: "Back to Project" }).click();
  await expect(page.locator("#site-survey")).toContainText("Signs 1/2");
  const overviewThumbnail = page
    .locator("#site-survey .reference-survey-photos figure")
    .first();
  await expect(overviewThumbnail.getByText("Height · 33 in")).toBeVisible();
  await expect(
    overviewThumbnail.getByTestId("survey-add-measurement-prompt"),
  ).toHaveCount(0);
});

test("General upload requires a Sign and keyboard cancellation sends no request", async ({
  page,
}) => {
  const uploadedSigns = await openSurvey(page);
  await page
    .getByLabel("Choose general project photos", { exact: true })
    .setInputFiles(localPhoto);
  const dialog = page.getByRole("dialog", {
    name: "Choose a Sign for these photos",
  });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  expect(uploadedSigns).toEqual([]);
  await page
    .getByLabel("Choose general project photos", { exact: true })
    .setInputFiles(localPhoto);
  await dialog.getByRole("button", { name: /North fascia/ }).click();
  await expect(
    page.getByRole("heading", { name: "Photos (1)", exact: true }),
  ).toBeVisible();
  expect(uploadedSigns).toEqual(["8"]);
});

test("A failed photo upload is visible and never increases the saved count", async ({
  page,
}) => {
  await openSurvey(page);
  await page.route("**/api/projects/project-assets", (route) =>
    route.fulfill({
      status: 503,
      json: { code: "PHOTO_STORAGE_UNAVAILABLE", traceId: "local-fixture" },
    }),
  );
  await page
    .getByLabel("Choose photos for North fascia", { exact: true })
    .setInputFiles(localPhoto);
  await expect(
    page.getByTestId("project-survey-drilldown").getByRole("alert"),
  ).toContainText("PHOTO_STORAGE_UNAVAILABLE");
  await expect(
    page.getByRole("heading", { name: "Photos (0)", exact: true }),
  ).toBeVisible();
});

test("Continue Survey opens the uploaded reference layout with real Sign identity", async ({
  page,
}) => {
  await openSurvey(page);
  const survey = page.getByTestId("project-survey-drilldown");
  await expect(survey).toHaveAttribute("aria-label", "Edit Survey");
  await expect(
    survey.getByRole("heading", { name: "Edit Survey", level: 1 }),
  ).toBeVisible();
  await expect(
    survey.getByText("Survey Fixture Client", { exact: true }),
  ).toBeVisible();
  await expect(
    survey.getByText("100 Congress Avenue", { exact: false }),
  ).toBeVisible();
  await expect(
    survey.getByRole("heading", { name: "PM checklist" }),
  ).toBeVisible();
  await expect(survey.getByText("Unavailable", { exact: true })).toBeVisible();
  await expect(
    survey.getByRole("heading", { name: "Photos (0)" }),
  ).toBeVisible();
  await expect(
    survey.getByRole("heading", { name: "General project photos" }),
  ).toBeVisible();
  await expect(
    survey.getByRole("heading", { name: "Project signs" }),
  ).toBeVisible();
  await expect(page.locator(".workspace-project-header")).toBeHidden();
  await expect(page.locator(".project-stage-nav")).toBeHidden();

  const cards = survey.getByTestId("survey-sign-card");
  await expect(cards).toHaveCount(signs.length);
  for (const sign of signs) {
    const card = cards.and(page.locator(`[data-sign-id="${sign.id}"]`));
    await expect(card).toContainText(sign.name);
    await expect(card.getByText(sign.pinLabel, { exact: true })).toBeVisible();
    await expect(
      card.getByRole("button", { name: "Take Photo" }),
    ).toBeVisible();
    for (const name of [
      "Add field note",
      "Defer to later",
      "Unable to survey",
    ]) {
      const action = card.getByRole("button", { name });
      await expect(action).toBeVisible();
      await expect(action).toHaveAttribute("aria-disabled", "true");
      await expect(action).toHaveAttribute("title", /.+/);
    }
  }

  await survey.getByRole("button", { name: "Back to Project" }).click();
  await expect(page.locator(".workspace-project-header")).toBeVisible();
  await expect(page.locator(".project-stage-nav")).toBeVisible();
  await expect(survey).toBeHidden();
});

test("Survey photo totals follow persisted assets and stay with the correct Sign", async ({
  page,
}) => {
  await openSurvey(page, true);
  const survey = page.getByTestId("project-survey-drilldown");
  await expect(
    survey.getByRole("heading", { name: "Photos (1)" }),
  ).toBeVisible();
  await expect(
    survey
      .getByTestId("survey-sign-card")
      .and(page.locator('[data-sign-id="8"]')),
  ).toContainText("0 photos");
  await expect(
    survey
      .getByTestId("survey-sign-card")
      .and(page.locator('[data-sign-id="19"]')),
  ).toContainText("1 photo");
});

test("Project Details shows all four active Survey thumbnails after refresh", async ({
  page,
}) => {
  await openSurvey(page, "four");
  await page.getByRole("button", { name: "Back to Project" }).click();
  await expect(
    page.locator("#site-survey .reference-survey-photos figure"),
  ).toHaveCount(4);
  await expect(page.locator("#site-survey")).toContainText("4 photos");
  await page.reload();
  await expect(
    page.locator("#site-survey .reference-survey-photos figure"),
  ).toHaveCount(4);
});

test("Survey drill-down has five-viewport visual evidence, no overflow or console errors", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openSurvey(page);
  await mkdir(evidenceDir, { recursive: true });
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.getByTestId("project-survey-drilldown")).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow at ${width}x${height}`).toBe(0);
    await page.screenshot({
      path: `${evidenceDir}/survey-${width}x${height}.png`,
      fullPage: true,
    });
  }
  expect(errors).toEqual([]);
});

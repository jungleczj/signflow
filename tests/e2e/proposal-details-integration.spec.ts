import { mkdir, writeFile } from "node:fs/promises";
import { expect, test, type Page } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";
import { resolveLocalSignCodes } from "../../apps/web/src/lib/sign-codes";
import { PRICING_DEFAULT_VALUES } from "../../apps/web/app/settings/pricing-settings";

const projectId = "42";
const timestamp = "2026-11-22T01:00:00Z";
const inputs = [
  {
    signId: "8",
    signName: "Main storefront",
    photoId: "72",
    artworkId: "13",
    jobId: "88",
    photoHash: "a".repeat(64),
    artworkHash: "d".repeat(64),
    dayHash: "1".repeat(64),
    width: 1200,
    height: 800,
    ppi: 10,
    widthRatio: 0.5,
    heightRatio: 0.25,
    material: "Acrylic",
    mounting: "Raceway Mount",
    lighting: "Halo",
  },
  {
    signId: "8",
    signName: "Main storefront",
    photoId: "73",
    artworkId: "14",
    jobId: "89",
    photoHash: "b".repeat(64),
    artworkHash: "e".repeat(64),
    dayHash: "2".repeat(64),
    width: 1000,
    height: 600,
    ppi: 20,
    widthRatio: 0.4,
    heightRatio: 0.5,
    material: "Aluminum",
    mounting: "Flush Mount",
    lighting: "Non-illuminated",
  },
  {
    signId: "9",
    signName: "Side entrance",
    photoId: "74",
    artworkId: "15",
    jobId: "90",
    photoHash: "c".repeat(64),
    artworkHash: "f".repeat(64),
    dayHash: "3".repeat(64),
    width: 1600,
    height: 900,
    ppi: 20,
    widthRatio: 0.25,
    heightRatio: 0.2,
    material: "Polycarbonate",
    mounting: "Backer Mount",
    lighting: "Front-lit",
  },
] as const;

function image(width: number, height: number, fill: string, padded = false) {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect x="${padded ? 40 : 0}" y="${padded ? 20 : 0}" width="${padded ? width - 80 : width}" height="${padded ? height - 40 : height}" fill="${fill}"/></svg>`,
  );
}

async function installFixture(
  page: Page,
  published = false,
  multiple = false,
  pricingTextOnly = false,
  reviewImages = false,
) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=proposal-ui-local-fixture",
  );
  const state = {
    reviewImages,
    failureAfterReview: false,
    frozenCards: false,
    archivedPair: false,
    legacyFirstCard: false,
    fullSet: false,
    legacyWidthOnly: false,
    legacyPadded: false,
    unmeasured: false,
    refined: false,
    region: "TX",
    city: "Austin",
    status: 200,
    published,
    executed: false,
    reads: 0,
    onlineRefreshes: 0,
  };
  const writes: string[] = [];
  const unexpected: string[] = [];
  const artworkReads: string[] = [];
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== "GET") {
      writes.push(`${request.method()} ${url.pathname}`);
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ code: "PROPOSAL_FIXTURE_BLOCKED_WRITE" }),
      });
      return;
    }
    const fulfill = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(body),
      });
    if (url.pathname === "/api/billing/entitlements") {
      await fulfill({
        plan: null,
        subscribed: false,
        quotas: null,
        features: [],
        balances: {},
        usage: { seats: 1, shop_locations: 0 },
      });
      return;
    }
    if (url.pathname === `/api/projects/${projectId}/budget-estimate`) {
      await fulfill({ saved: null });
      return;
    }
    if (url.pathname === `/api/projects/${projectId}/local-sign-codes`) {
      if (url.searchParams.get("refresh") === "1") state.onlineRefreshes += 1;
      if (state.status !== 200) {
        await fulfill({ code: "SIGN_CODES_ARCHIVE_UNAVAILABLE" }, 503);
        return;
      }
      if (!state.region) {
        await fulfill({ codes: null, availability: "SIGN_LOCATION_REQUIRED" });
        return;
      }
      await fulfill({
        codes: resolveLocalSignCodes({
          state: state.region,
          city: state.city,
          country: "US",
          signType: url.searchParams.get("signType"),
        }),
        availability: "PUBLISHED",
      });
      return;
    }
    if (url.pathname === "/api/pricing-settings") {
      await fulfill({ values: PRICING_DEFAULT_VALUES, version: 2 });
      return;
    }
    if (url.pathname === `/api/projects/${projectId}`) {
      state.reads += 1;
      if (state.status !== 200) {
        await fulfill({ code: "PROJECT_LOCATION_UNAVAILABLE" }, state.status);
        return;
      }
      await fulfill({
        workspace: {
          project: {
            id: projectId,
            organization_id: "7",
            client_name: "Proposal integration fixture",
            name: "Two Sign project",
            notes: "",
            origin: "MANUAL",
            current_milestone: state.executed ? "agreement_executed" : state.published
              ? "proposal_published"
              : "concept_selected",
            version: 3,
          },
          sites: [
            {
              id: "5",
              organization_id: "7",
              address_line_1: "100 Main Street",
              city: state.city,
              region: state.region,
              postal_code: "78701",
              country_code: "US",
            },
          ],
          signs: [inputs[0], inputs[2]].map((input) => ({
            id: input.signId,
            name: input.signName,
            color: "#123456",
            pin_shape: "WALL",
            pin_label: `S${input.signId}`,
            border: true,
          })),
          contacts: [],
          surveyors: [],
          maps: [],
          opportunityLinks: [],
          stageEvents: state.published
            ? [
                {
                  milestone: "proposal_published",
                  metadata: { priceCents: 250000, published: true },
                },
              ]
            : [],
        },
      });
      return;
    }
    if (url.pathname === `/api/projects/${projectId}/mockup`) {
      await fulfill({
        workspace: {
          projectId,
          organizationId: "7",
          surveyPhotoCounts: {
            activePhotos: 3,
            measuredPhotos: 3,
            coreMeasuredPhotos: 3,
          },
          signs: ["8", "9"].map((signId) => {
            const photos = inputs.filter((input) => input.signId === signId);
            return {
              id: signId,
              name: photos[0]!.signName,
              photos: photos.map((input) => ({
                id: input.photoId,
                cleanupSessionId: null,
                activeCleanupVersionId: null,
                content_hash: input.photoHash,
                mime_type: "image/svg+xml",
                width_pixels: input.width,
                height_pixels: input.height,
                created_at: timestamp,
              })),
              measurements: photos.map((input, index) => ({
                id: String(Number(input.photoId) + 100),
                photo_version_id: input.photoId,
                accuracy: state.legacyWidthOnly
                  ? "CALIBRATION_REVIEW_REQUIRED"
                  : "FIELD_CALIBRATED",
                pixels_per_inch: input.ppi,
                real_length_inches: input.width / input.ppi,
                verification_error_percent: 0,
                dimensionKind: index ? "HEIGHT" : "WIDTH",
                coreMeasurement: true,
                created_at: timestamp,
              })),
              artworks: [
                ...photos,
                ...(state.legacyWidthOnly && signId === "8"
                  ? [
                      {
                        ...inputs[0],
                        artworkId: "18",
                        artworkHash: "9".repeat(64),
                      },
                    ]
                  : []),
              ].map((input) => ({
                id: input.artworkId,
                photo_version_id: input.photoId,
                content_hash: input.artworkHash,
                mime_type: "image/svg+xml",
                width_pixels: 400,
                height_pixels: 100,
                created_at: timestamp,
              })),
              cleanups: [],
              concepts: [],
              generatedMockups: photos.map((input) => {
                const jobId =
                  state.refined && input.jobId === "88" ? "91" : input.jobId;
                const dayHash =
                  state.refined && input.jobId === "88"
                    ? "4".repeat(64)
                    : input.dayHash;
                const generation = {
                  photoVersionId: input.photoId,
                  activeCleanupVersionId: null,
                  latestJobId: jobId,
                  latestStatus: "SUCCEEDED",
                  latestCreatedAt: timestamp,
                  currentJobId: jobId,
                  currentCleanupVersionId: null,
                  currentAt: timestamp,
                  dayAsset: {
                    contentHash: dayHash,
                    mimeType: "image/svg+xml",
                    widthPixels: 120,
                    heightPixels: 80,
                    createdAt: timestamp,
                  },
                  nightAsset: null,
                };
                return state.reviewImages
                  ? {
                      ...generation,
                      latestStatus: "MANUAL_REVIEW",
                      currentJobId: null,
                      currentAt: null,
                      dayAsset: null,
                      nightAsset: null,
                      ...(state.failureAfterReview && input.jobId === "88"
                        ? {
                            latestJobId: "92",
                            latestStatus: "FAILED",
                            currentJobId: "88",
                            currentAt: timestamp,
                            dayAsset: {
                              ...generation.dayAsset,
                              contentHash: input.dayHash,
                            },
                          }
                        : {}),
                      available: {
                        jobId,
                        status: "MANUAL_REVIEW",
                        cleanupVersionId: null,
                        createdAt: timestamp,
                        faceColor: null,
                        dayAsset: generation.dayAsset,
                        nightAsset: null,
                      },
                    }
                  : generation;
              }),
            };
          }),
        },
        capabilities: { imageCleanup: { available: true, code: "AVAILABLE" } },
      });
      return;
    }
    if (url.pathname.endsWith("/mockup/cleanup-session")) {
      const input =
        inputs.find(
          (input) => input.photoId === url.searchParams.get("photoVersionId"),
        ) ?? inputs[0];
      await fulfill({
        workspace: {
          projectId,
          organizationId: "7",
          signId: input.signId,
          photoVersionId: input.photoId,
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
      });
      return;
    }
    if (url.pathname.endsWith("/mockup/generation")) {
      const input =
        inputs.find(
          (input) =>
            input.jobId === url.searchParams.get("jobId") ||
            input.photoId === url.searchParams.get("photoVersionId"),
        ) ?? inputs[0];
      if (state.failureAfterReview && url.searchParams.get("jobId") === "88") {
        await fulfill({
          job: {
            id: "88",
            status: "SUCCEEDED",
            cleanupVersionId: null,
            dayUrl: `/api/projects/${projectId}/assets/${input.dayHash}`,
            nightUrl: null,
            nightView: false,
            artworkVersionId: input.artworkId,
            errorCode: null,
          },
          traceId: "older-approved",
        });
        return;
      }
      // The first photo spans 120 × 80 inches. Both jobs cover x=30..90,
      // but a per-card edit only reports the last text's x=70..90 at job level.
      const placed = (x: number, y: number, w: number, h: number) => ({
        centerX: x / 120,
        centerY: y / 80,
        widthRatio: w / 120,
        heightRatio: h / 80,
        rotationDegrees: 0,
      });
      const pair = state.archivedPair && input.jobId === "88";
      const textPlacement = placed(80, 51, 20, 8);
      const fullSet = state.fullSet && input.jobId === "88";
      const cards = fullSet ? Array.from({ length: 40 }, (_, index) => ({
        id: index < 20 ? String(100 + index) : "line-" + index,
        artworkVersionId: String(100 + index),
        kind: index < 20 ? "artwork" : "text",
        placement: placed(12 + (index % 5) * 24, 5 + Math.floor(index / 5) * 10, 20, 8),
        confirmedDimensions: { widthInches: 20, heightInches: 8, accuracy: "FIELD_CALIBRATED" },
      })) : [];
      await fulfill({
        job: {
          id: state.refined && input.jobId === "88" ? "91" : input.jobId,
          status: state.reviewImages ? "MANUAL_REVIEW" : "SUCCEEDED",
          autoRefine: false,
          cleanupVersionId: null,
          ...(fullSet ? {
            cardElements: cards,
            cardTextLines: cards.slice(20).map(({ id, placement }, index) => ({
              id, text: "Side " + (index + 1), placement,
              signType: "Channel Letters", fontFamily: "Inter", fontWeight: 600,
              outline: 0, spacing: 0, lighting: "Halo", mount: input.mounting,
              material: "Acrylic", faceColor: "#123456", returnColor: "#000000", ledColor: "#FFFFFF",
            })),
          } : state.frozenCards && input.jobId === "88"
            ? {
                cardElements: [
                  {
                    id: input.artworkId,
                    artworkVersionId: input.artworkId,
                    kind: "artwork",
                    placement: pair ? placed(51, 32.5, 42, 15) : undefined,
                    confirmedDimensions: state.legacyFirstCard ? undefined : state.unmeasured
                      ? {
                          accuracy: "VISUAL_ONLY",
                          widthInches: null,
                          heightInches: null,
                        }
                      : {
                          accuracy: "FIELD_CALIBRATED",
                          widthInches: 42,
                          heightInches: 15,
                        },
                  },
                  ...(multiple
                    ? [
                        {
                          id: "separate-text",
                          artworkVersionId: input.artworkId,
                          kind: "text",
                          placement: pair ? textPlacement : undefined,
                          confirmedDimensions: {
                            accuracy: "FIELD_CALIBRATED",
                            widthInches: 20,
                            heightInches: 8,
                          },
                        },
                      ]
                    : []),
                ],
              }
            : {}),
          dayUrl: `/api/projects/${projectId}/assets/${state.refined && input.jobId === "88" ? "4".repeat(64) : input.dayHash}`,
          nightUrl: null,
          nightView: false,
          artworkVersionId: input.artworkId,
          placement: pair
            ? state.refined
              ? textPlacement
              : placed(60, 40, 60, 30)
            : {
                centerX: 0.5,
                centerY: 0.5,
                widthRatio: input.widthRatio,
                heightRatio: state.legacyWidthOnly
                  ? undefined
                  : input.heightRatio,
                rotationDegrees: 0,
              },
          spec: {
            ...(multiple && input.photoId === "72"
              ? {
                  composition: {
                    version: 1,
                    artworkHash: input.artworkHash,
                    widthPixels: 400,
                    heightPixels: 200,
                    textLines: [
                      {
                        id: "separate-text",
                        text: "test",
                        signType: pricingTextOnly
                          ? "Channel Letters"
                          : "Channel Shape (Beta)",
                        fontFamily: "Inter",
                        fontWeight: 600,
                        outline: 0,
                        spacing: 0,
                        lighting: "Halo",
                        mount: state.frozenCards ? input.mounting : "Flush Mount",
                        material: "Acrylic",
                        faceColor: "#123456",
                        returnColor: "#000000",
                        ledColor: "#FFFFFF",
                        fontHash: "7".repeat(64),
                        pathHash: "8".repeat(64),
                        placement: {
                          centerX: 0.5,
                          centerY: 0.8,
                          widthRatio: 0.3,
                          rotationDegrees: 0,
                        },
                        bounds: { x: 0.25, y: 0.75, width: 0.5, height: 0.15 },
                      },
                    ],
                    artworkElements: pricingTextOnly
                      ? []
                      : [
                          {
                            artworkVersionId: input.artworkId,
                            sourceHash: input.artworkHash,
                            placement: {
                              centerX: 0.5,
                              centerY: 0.2,
                              widthRatio: 0.5,
                              rotationDegrees: 0,
                            },
                            bounds: {
                              x: 0.025,
                              y: 0.05,
                              width: 0.75,
                              height: 0.2,
                            },
                            spec: {
                              signType: "Channel Letters",
                              fabrication: "Fabricate selected artwork",
                              material: "Acrylic",
                              mounting: "Raceway Mount",
                              lighting: "Halo",
                              face: {
                                enabled: true,
                                color: { source: "ARTWORK" },
                              },
                              return: {
                                enabled: true,
                                color: { source: "ARTWORK" },
                              },
                              led: {
                                enabled: true,
                                color: { source: "ARTWORK" },
                              },
                              backer: { enabled: false },
                            },
                          },
                        ],
                  },
                }
              : {}),
            signType:
              input.photoId === "73"
                ? "Dimensional Letters"
                : "Channel Letters",
            fabrication: "Fabricate the selected construction",
            material: input.material,
            mounting: input.mounting,
            lighting: input.lighting,
            face: {
              enabled: true,
              color: { source: "CUSTOM", srgb: "#123456" },
            },
            return: {
              enabled: true,
              color: { source: "CUSTOM", srgb: "#654321" },
            },
            led: {
              enabled: input.lighting !== "Non-illuminated",
              color: { source: "CUSTOM", srgb: "#FFF1D8" },
            },
            backer: { enabled: false },
          },
          errorCode: state.reviewImages ? "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED" : null,
        },
        traceId: "proposal-integration-fixture",
      });
      return;
    }
    const hash = url.pathname.split("/").at(-1);
    for (const input of inputs) {
      if (
        hash === input.photoHash ||
        hash === input.dayHash ||
        (state.refined && hash === "4".repeat(64)) ||
        hash === input.artworkHash
      ) {
        if (hash === input.artworkHash) artworkReads.push(url.search);
        await route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body:
            hash === input.artworkHash
              ? multiple && input.photoId === "72"
                ? Buffer.from(
                    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect x="10" y="10" width="300" height="40" fill="#123456"/><rect x="100" y="150" width="200" height="30" fill="#654321"/></svg>',
                  )
                : image(
                    400,
                    100,
                    "#123456",
                    !state.legacyWidthOnly || state.legacyPadded,
                  )
              : image(
                  input.width,
                  input.height,
                  hash === input.photoHash ? "#d7d2c7" : "#c8d2c5",
                ),
        });
        return;
      }
    }
    unexpected.push(url.pathname);
    await fulfill({ code: "PROPOSAL_FIXTURE_UNKNOWN_ROUTE" }, 404);
  });
  return { state, writes, unexpected, artworkReads };
}

async function openProposal(page: Page, label = "Build Proposal") {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) => socket.close());
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  const trigger = page.getByRole("button", { name: label, exact: true });
  await expect(trigger).toBeVisible();
  const details = page.locator("#mockup-proposal-details [data-proposal-details]");
  await expect(details).toHaveCount(1);
  await expect(
    details.getByRole("region", { name: "Price estimate", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Hide Editor", exact: true }).click();
  await expect(page.locator("[data-proposal-details]")).toHaveCount(0);
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(
    new RegExp(`/projects/${projectId}/proposal\\?signId=8&photoId=72$`),
  );
  await expect(
    page.getByRole("heading", { name: "Proposal Editor" }),
  ).toBeVisible();
}

async function openSellerSignature(page: Page) {
  await page.getByRole("button", { name: "Signature", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Signflow signature" });
  const canvas = dialog.locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Signature canvas is missing");
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 40, { steps: 8 });
  await page.mouse.up();
  const submit = dialog.getByRole("button", { name: "Submit signature" });
  await submit.focus();
  await expect(submit).toBeFocused();
  return { dialog, submit, alert: dialog.getByRole("alert") };
}

test("seller signature distinguishes loading from a preview-only price without sending either", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.frozenCards = true;
  let resume!: () => void;
  const ready = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/budget-estimate?*", async (route) => {
    await ready;
    await route.fallback();
  });
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  await expect(
    page.getByText("Concept A", { exact: true }).first(),
  ).toBeVisible();
  const { dialog, submit, alert } = await openSellerSignature(page);
  try {
    await submit.press("Enter");
    await expect(alert).toContainText("loading");
    expect(fixture.writes).toEqual([]);
  } finally {
    resume();
  }
  await expect(
    page.getByText("Concept A · Budgetary estimate $2,017.50"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Export PDF", exact: true }),
  ).toBeEnabled();
  await submit.press("Enter");
  await expect(alert).toContainText("Calculate");
  await expect(submit).toBeFocused();
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await alert.scrollIntoViewIfNeeded();
    expect(
      await dialog.evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await dialog.screenshot({
      path: testInfo.outputPath(`signature-${width}.png`),
    });
  }
  expect(errors).toEqual([]);
  expect(fixture.writes).toEqual([]);
});

test("saves a budget from the visible mockup and restores it in Build Proposal", async ({
  page,
}, testInfo) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.frozenCards = true;
  const saves: Record<string, unknown>[] = [];
  const scope = { signId: "8", photoId: "72", generationId: "88" };
  await page.route("**/api/projects/42/budget-estimate*", async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      saves.push(request.postDataJSON());
      await route.fulfill({ json: { ok: true } });
      return;
    }
    const params = Object.fromEntries(new URL(request.url()).searchParams);
    expect(params).toEqual(scope);
    await route.fulfill({ json: { saved: saves.at(-1) ?? null } });
  });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  const panel = page.locator("#mockup-proposal-details");
  const calculate = panel.getByRole("button", {
    name: "Calculate",
    exact: true,
  });
  await expect(calculate).toBeEnabled({ timeout: 15000 });
  await expect(panel).toContainText("Budgetary estimate $2,017.50 · Not saved");
  expect(saves).toHaveLength(0);
  await calculate.click();
  await expect(panel).toContainText("Budgetary estimate from saved pricing");
  await expect(panel).not.toContainText("Budgetary estimate $2,017.50 · Not saved");
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({
    ...scope,
    pricingBookVersion: 2,
    inputHash: expect.stringMatching(/^[0-9a-f]{64}$/),
    estimate: { totalCents: 201750 },
  });
  await page.reload();
  await expect(panel).toContainText("$2,017.50");
  await page
    .getByRole("button", { name: "Build Proposal", exact: true })
    .click();
  await expect(
    page
      .locator("[data-proposal-page]")
      .filter({ hasText: "Pricing breakdown" }),
  ).toContainText("$2,017.50");
  await expect(
    page.getByText("Concept A · Budgetary estimate $2,017.50"),
  ).toBeVisible();
  await expect(
    page.getByText(/Concept A · 3 ft 6 in W × 1 ft 3 in H/),
  ).toBeVisible();
  const { dialog, submit, alert } = await openSellerSignature(page);
  let prints = 0;
  let submissions = 0;
  await page.route(
    "**/api/signatures/fixture/party-signature?role=CLIENT",
    (route) =>
      route.fulfill({
        json: { status: "SELLER_SIGNED", signatureDataUrl: null },
      }),
  );
  await page.route("**/api/proposal-pdf/print", async (route) => {
    prints++;
    const { html } = route.request().postDataJSON();
    expect(html).toContain("$2,017.50");
    expect(html).toContain('alt="Signflow authorization signature"');
    expect(html).not.toContain("Submit signature");
    expect(html).not.toContain("data-signature-overlay");
    // The deployment can change after this editor loaded. The PDF must not
    // need to fetch an old Next build's stylesheets to recover its layout.
    expect(html).toContain("data-proposal-print-css");
    expect(html).not.toMatch(/<link\b[^>]*rel="stylesheet"/i);
    if (prints === 1) {
      await route.fulfill({
        status: 503,
        json: { code: "PROPOSAL_PDF_RENDER_FAILED" },
      });
      return;
    }
    const pdf = await page.pdf({ format: "Letter", printBackground: true });
    await route.fulfill({ contentType: "application/pdf", body: pdf });
  });
  await page.route("**/api/signatures/ceremonies", async (route) => {
    submissions++;
    const request = route.request();
    expect(request.headers()["idempotency-key"]).toBeTruthy();
    const data = await new Response(request.postDataBuffer(), {
      headers: { "content-type": request.headers()["content-type"] },
    }).formData();
    expect(data.get("projectId")).toBe(projectId);
    expect(JSON.parse(String(data.get("snapshot")))).toMatchObject({
      priceCents: 201750,
      proposalVersion: Number(data.get("expectedVersion")),
    });
    expect(data.get("signature")).toMatchObject({ type: "image/png" });
    expect(data.get("proposalPdf")).toMatchObject({ type: "application/pdf" });
    await route.fulfill({
      status: 201,
      json: { signUrl: "/sign/fixture", status: "SELLER_SIGNED" },
    });
  });
  await submit.click();
  await expect(alert).toContainText("PDF");
  expect(prints).toBe(1);
  expect(submissions).toBe(0);
  await expect(
    page.getByAltText("Signflow authorization signature"),
  ).toHaveCount(0);
  await dialog.screenshot({ path: testInfo.outputPath("print-error.png") });
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith("signflow.signature."))
        throw new Error("QuotaExceededError");
      setItem.call(this, key, value);
    };
  });
  await submit.click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByAltText("Signflow authorization signature"),
  ).toHaveCount(1);
  expect(prints).toBe(2);
  expect(submissions).toBe(1);
  expect(saves).toHaveLength(1);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("lists each artwork and text card at its frozen size in the proposal", async ({
  page,
}, testInfo) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, true, false, true);
  fixture.state.frozenCards = true;
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  const primary = page
    .locator("[data-proposal-page]")
    .filter({ has: page.getByAltText("Day mockup") })
    .first();
  const sizes = page
    .getByRole("switch", { name: "Per-element dimensions", exact: true })
    .first();
  await expect(sizes).toHaveAttribute("aria-checked", "true");
  await expect(primary).toContainText("3 ft 6 in");
  await sizes.click();
  await expect(primary).not.toContainText("3 ft 6 in");
  await page.reload();
  await expect(sizes).toHaveAttribute("aria-checked", "false");
  await expect(primary).not.toContainText("3 ft 6 in");
  await sizes.click();
  await expect(primary).toContainText("3 ft 6 in");
  await expect(primary).toContainText("1 ft 3 in");
  await expect(primary).toContainText("1 ft 8 in");
  await expect(primary).toContainText("8 in");
  await page
    .getByRole("switch", { name: "Measurement diagram", exact: true })
    .first()
    .click();
  await expect(primary.getByText("3 ft 6 in", { exact: true })).toHaveCount(2);
  await expect(primary.getByText("1 ft 8 in", { exact: true })).toHaveCount(2);
  await page
    .getByRole("switch", { name: "Cross-section detail", exact: true })
    .first()
    .click();
  await expect(
    primary.getByText("HEIGHT: 8 in", { exact: true }),
  ).toBeVisible();
  await expect(
    primary.getByText("HEIGHT: 1 ft 3 in", { exact: true }),
  ).toBeVisible();
  // Each card has a size but the shared raceway has no verified span.
  await expect(page.getByText("Pricing details unavailable")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect
    .poll(() =>
      primary.evaluate((node) => node.scrollHeight - node.clientHeight),
    )
    .toBeLessThanOrEqual(1);
  await page.pdf({
    path: testInfo.outputPath("two-cards.pdf"),
    format: "Letter",
    printBackground: true,
  });
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("prices the same archived pair after appending a card and keeping the best Refine", async ({
  page,
}, testInfo) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, true, false, true);
  fixture.state.frozenCards = true;
  fixture.state.archivedPair = true;
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  const pages = page.locator("[data-proposal-page]");
  const primary = pages
    .filter({ has: page.getByAltText("Day mockup") })
    .first();
  const pricing = pages.filter({ hasText: "Pricing breakdown" });
  const total = pricing.locator("strong").last();
  await expect(total).toHaveText("$4,599.50");
  await expect(
    page.getByText(
      /Concept A · .*3 ft 6 in W × 1 ft 3 in H.*1 ft 8 in W × 8 in H/,
    ),
  ).toBeVisible();

  fixture.state.refined = true;
  await page.reload();
  await expect(primary.getByAltText("Day mockup")).toHaveAttribute(
    "src",
    /4{64}/,
  );
  await expect(
    page
      .getByRole("switch", { name: "Per-element dimensions", exact: true })
      .first(),
  ).toHaveAttribute("aria-checked", "true");
  await page.emulateMedia({ media: "print" });
  for (const value of ["3 ft 6 in", "1 ft 3 in", "1 ft 8 in", "8 in"])
    await expect(primary.getByText(value, { exact: true })).toBeVisible();
  await expect(total).toHaveText("$4,599.50");
  await page.emulateMedia({ media: "screen" });
  for (const name of ["Measurement diagram", "Cross-section detail"]) {
    await page.getByRole("switch", { name, exact: true }).first().click();
  }
  await page.emulateMedia({ media: "print" });
  await expect(primary.getByText("HEIGHT: 8 in", { exact: true })).toBeVisible();
  await expect(primary.getByText("HEIGHT: 1 ft 3 in", { exact: true })).toBeVisible();
  await expect(total).toHaveText("$4,599.50");
  await page.pdf({
    path: testInfo.outputPath("appended-best-pair.pdf"),
    format: "Letter",
    printBackground: true,
  });
  fixture.state.legacyFirstCard = true;
  await page.reload();
  await expect(primary.getByText("3 ft 6 in", { exact: true })).toHaveCount(2);
  await expect(total).toHaveText("$4,599.50");
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("keeps all 40 archived dimensions on the printed and captured pages", async ({
  page,
}, testInfo) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.fullSet = true;
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  const pages = page.locator("[data-proposal-page]");
  const last = pages.getByText("Line 20: Side 20", { exact: true });
  await expect(last).toBeVisible();
  const checkPages = async (count: number) => {
    await expect(pages).toHaveCount(count);
    const clipped = await pages.evaluateAll((items) =>
      items.flatMap((sheet, i) =>
        sheet.scrollHeight > sheet.clientHeight + 1 ? [i + 1] : [],
      ),
    );
    expect(clipped).toEqual([]);
    await expect(
      pages.getByText("Estimated total", { exact: true }),
    ).toBeVisible();
    await expect(last).toHaveCount(1);
    const rows = await pages
      .getByText(/^(Artwork [0-9]+|Line [0-9]+: Side [0-9]+)$/)
      .allTextContents();
    expect(rows).toEqual(
      Array.from({ length: 40 }, (_, i) =>
        i < 20 ? `Artwork ${i + 1}` : `Line ${i - 19}: Side ${i - 19}`,
      ),
    );
    await expect(pages.nth(count - 2)).toContainText("$83,073.00");
    const footers = await pages.locator("footer").allTextContents();
    expect(footers.map((t) => t.match(/Page [0-9]+ of [0-9]+/)?.[0])).toEqual(
      Array.from({ length: count }, (_, i) => `Page ${i + 1} of ${count}`),
    );
  };
  await page.emulateMedia({ media: "print" });
  await checkPages(11);
  await page.pdf({
    path: testInfo.outputPath("full-set.pdf"),
    format: "Letter",
    printBackground: true,
  });
  await page.emulateMedia({ media: "screen" });
  for (const name of ["Measurement diagram", "Cross-section detail"]) {
    await page.getByRole("switch", { name, exact: true }).first().click();
  }
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-proposal-capture", ""),
  );
  await checkPages(22);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("prices a legacy width-only job using its artwork and reference despite a later draft", async ({
  page,
}, testInfo) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.legacyWidthOnly = true;
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  const summary = page.getByText(
    /Concept A · 5 ft W × 1 ft 3 in H · Calibration review required/,
  );
  await expect(summary).toBeVisible();
  const pricing = page
    .locator("[data-proposal-page]")
    .filter({ hasText: "Pricing breakdown" });
  await expect(pricing).toContainText("$2,107.50");
  await page
    .getByRole("switch", { name: "Measurement diagram", exact: true })
    .first()
    .click();
  await expect(
    page.getByText("CALIBRATION REVIEW REQUIRED", { exact: true }),
  ).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(summary).toBeVisible();
  await expect(pricing).toBeVisible();
  await page.pdf({
    path: testInfo.outputPath("legacy.pdf"),
    format: "Letter",
    printBackground: true,
  });
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("excludes transparent padding from a legacy sign and its raceway budget", async ({
  page,
}) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.legacyWidthOnly = true;
  fixture.state.legacyPadded = true;
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  // A 60 x 15 in canvas has only 320 x 60 visible pixels of 400 x 100.
  await expect(
    page.getByText(/Concept A · 4 ft W × 9 in H · Calibration review required/),
  ).toBeVisible();
  await expect(
    page.locator("[data-proposal-page]").filter({ hasText: "Pricing breakdown" }),
  ).toContainText("$1,786.50");
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("restores the same available mockup and specs as Proposal after a newer job fails", async ({
  page,
}) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.refined = true;
  fixture.state.frozenCards = true;
  fixture.state.failureAfterReview = true;
  // The older approved job can finish loading before the visible review.
  await page.route(/\/mockup\/generation\?jobId=91$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    await route.fallback();
  });
  const budgets: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.pathname.endsWith("/budget-estimate") &&
      url.searchParams.get("photoId") === "72"
    )
      budgets.push(url.searchParams.get("generationId") ?? "");
  });
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  const checkEditor = async () => {
    await expect(after).toHaveAttribute("src", /4{64}/);
    await expect(page.locator("#mockup-proposal-details")).toContainText(
      "3 ft 6 in",
    );
    await expect.poll(() => budgets.at(-1)).toBe("91");
    expect(budgets).not.toContain("88");
  };
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await checkEditor();
  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(after).toHaveAttribute("src", /2{64}/);
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await checkEditor();
  budgets.length = 0;
  await page.reload();
  await checkEditor();
  await page
    .getByRole("button", { name: "Build Proposal", exact: true })
    .click();
  await expect(page.getByAltText("Day mockup").first()).toHaveAttribute(
    "src",
    /4{64}/,
  );
  await expect(
    page.getByText(/Concept A · 3 ft 6 in W × 1 ft 3 in H/),
  ).toBeVisible();
  await expect(page.getByText("$2,017.50").first()).toBeVisible();
  expect(budgets).not.toContain("88");
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("restores the same available mockup after a temporary review read error clears", async ({
  page,
}) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.refined = true;
  fixture.state.frozenCards = true;
  fixture.state.failureAfterReview = true;
  const read = /\/mockup\/generation\?jobId=91$/;
  await page.route(read, (route) =>
    route.fulfill({ status: 503, json: { code: "MOCKUP_DATABASE_FAILED" } }),
  );
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await expect(after).toHaveAttribute("src", /1{64}/);
  await page.unroute(read);
  await page.reload();
  await expect(after).toHaveAttribute("src", /4{64}/);
  await expect(page.locator("#mockup-proposal-details")).toContainText(
    "3 ft 6 in",
  );
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("restores the same available mockup when a pending edit fails during recovery", async ({
  page,
}) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.refined = true;
  fixture.state.frozenCards = true;
  fixture.state.failureAfterReview = true;
  await page.addInitScript(() =>
    sessionStorage.setItem(
      "signflow:mockup-generation-pending:42:8:72:original",
      "92",
    ),
  );
  await page.route(/\/mockup\/generation\?jobId=92$/, (route) =>
    route.fulfill({
      json: {
        job: {
          id: "92",
          status: "FAILED",
          cleanupVersionId: null,
          dayUrl: null,
          nightUrl: null,
          nightView: false,
          errorCode: "MOCKUP_PROVIDER_TIMEOUT",
        },
      },
    }),
  );
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await expect(
    page.getByText(/The image provider could not be reached/),
  ).toBeVisible();
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  await expect(after).toHaveAttribute("src", /4{64}/);
  await page
    .getByRole("button", { name: "View Main storefront, photo 2" })
    .click();
  await expect(after).toHaveAttribute("src", /2{64}/);
  await page
    .getByRole("button", { name: "View Main storefront, photo 1" })
    .click();
  await expect(after).toHaveAttribute("src", /4{64}/);
  await expect(page.locator("#mockup-proposal-details")).toContainText(
    "3 ft 6 in",
  );
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("Proposal preview recovers its exact measurements and price after transient reads", async ({
  page,
}) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.frozenCards = true;
  const reads = new Map<string, number>();
  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const target =
      url.pathname === "/api/projects/42/mockup" ||
      (url.pathname.endsWith("/mockup/generation") &&
        url.searchParams.get("jobId") === "88") ||
      (url.pathname.endsWith("/budget-estimate") &&
        url.searchParams.get("generationId") === "88") ||
      url.pathname === "/api/pricing-settings";
    if (!target || request.method() !== "GET") return route.fallback();
    const count = (reads.get(url.pathname) ?? 0) + 1;
    reads.set(url.pathname, count);
    if (count > 1) return route.fallback();
    if (url.pathname.endsWith("/budget-estimate")) return route.abort("failed");
    return route.fulfill({ status: 503, body: "Service unavailable" });
  });
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  await expect(
    page.getByText(/Concept A · 3 ft 6 in W × 1 ft 3 in H/),
  ).toBeVisible();
  await expect(page.getByText("$2,017.50").first()).toBeVisible();
  expect([...reads.values()]).toEqual([2, 2, 2, 2]);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("Proposal preview never retries a denied estimate or displays the previous price", async ({
  page,
}) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.frozenCards = true;
  let denied = 0;
  let bookReads = 0;
  await page.route("**/api/pricing-settings", async (route) => {
    bookReads++;
    await route.fallback();
  });
  await page.route("**/budget-estimate?*", async (route) => {
    if (
      new URL(route.request().url()).searchParams.get("generationId") !== "91"
    )
      return route.fallback();
    denied++;
    return route.fulfill({ status: 403, json: { code: "ACCESS_DENIED" } });
  });
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  await expect(page.getByText("$2,017.50").first()).toBeVisible();
  fixture.state.refined = true;
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("signflow:project-artifacts-changed", {
        detail: { version: 1, projectId: "42" },
      }),
    ),
  );
  await expect(page.getByAltText("Day mockup").first()).toHaveAttribute(
    "src",
    /4{64}/,
  );
  await expect.poll(() => denied).toBe(1);
  await expect(
    page.getByText("Pricing details unavailable").first(),
  ).toBeVisible();
  await expect(page.getByText("$2,017.50")).toHaveCount(0);
  expect(denied).toBe(1);
  expect(bookReads).toBe(1);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("Proposal preview clears existing details when workspace access is revoked", async ({
  page,
}) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.frozenCards = true;
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  await expect(page.getByText("$2,017.50").first()).toBeVisible();
  let denied = 0;
  await page.route("**/api/projects/42/mockup", async (route) => {
    denied++;
    return route.fulfill({ status: 403, json: { code: "ACCESS_DENIED" } });
  });
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("signflow:project-artifacts-changed", {
        detail: { version: 1, projectId: "42" },
      }),
    ),
  );
  await expect(page.getByAltText("Day mockup")).toHaveCount(0);
  await expect(page.getByText(/Concept A · 3 ft 6 in/)).toHaveCount(0);
  await expect(page.getByText("$2,017.50")).toHaveCount(0);
  expect(denied).toBe(1);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("Proposal preview stops after a second failed detail read and keeps other concepts", async ({
  page,
}) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.frozenCards = true;
  let attempts = 0;
  await page.route(/\/mockup\/generation\?jobId=88$/, (route) => {
    attempts++;
    return route.fulfill({
      status: 500,
      json: { code: "MOCKUP_DATABASE_FAILED" },
    });
  });
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  await expect.poll(() => attempts).toBe(2);
  await expect(
    page.getByRole("button", { name: "Export PDF", exact: true }),
  ).toBeEnabled();
  await expect(page.getByAltText("Day mockup").nth(1)).toHaveAttribute(
    "src",
    /2{64}/,
  );
  await expect(page.getByText("$2,017.50")).toHaveCount(0);
  expect(attempts).toBe(2);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("shows frozen measurements and budget for the displayed review pair, including after Refine", async ({
  page,
}) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  const budgetReads: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/budget-estimate"))
      budgetReads.push(url.searchParams.get("generationId") ?? "");
  });
  fixture.state.frozenCards = true;
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  const pages = page.locator("[data-proposal-page]");
  const primary = pages
    .filter({ has: page.getByAltText("Day mockup") })
    .first();
  await expect(
    page.getByText(/Concept A · 3 ft 6 in W × 1 ft 3 in H/),
  ).toBeVisible();
  const toggles = page.getByRole("switch", {
    name: "Sign elements",
    exact: true,
  });
  await toggles.first().click();
  await expect(
    primary.getByText("3 ft 6 in W × 1 ft 3 in H", { exact: true }),
  ).toBeVisible();
  await toggles.nth(1).click();
  await expect(
    pages.filter({ has: page.getByAltText("Day mockup") }).nth(1),
  ).toContainText("1 ft 8 in W × 1 ft 3 in H");
  const pricing = pages.filter({ hasText: "Pricing breakdown" });
  await expect(pricing).toContainText("Estimated total");
  const total = await pricing.locator("strong").last().innerText();
  expect(total).toBe("$2,017.50");
  fixture.state.refined = true;
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("signflow:project-artifacts-changed", {
        detail: { version: 1, projectId: "42" },
      }),
    ),
  );
  await expect(primary.getByAltText("Day mockup")).toHaveAttribute(
    "src",
    /4{64}/,
  );
  await expect(pricing).toContainText(total);
  await page.reload();
  await expect(primary).toContainText("3 ft 6 in W × 1 ft 3 in H");
  await expect(pricing).toContainText(total);
  expect(budgetReads).toEqual(["88", "91", "91"]);
  fixture.state.unmeasured = true;
  await page.reload();
  await expect(primary).toContainText("VISUAL_ONLY");
  await expect(page.getByText("Pricing details unavailable")).toBeVisible();
  await expect(pricing).toHaveCount(0);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("updates both proposal cards and PDF preview to a better Refine without confirmation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
    socket.close(),
  );
  const fixture = await installFixture(page, false, false, false, true);
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  const card = page.getByAltText("Concept A Day preview", { exact: true });
  const pdf = page.getByAltText("Day mockup", { exact: true }).first();
  await expect(card).toHaveAttribute("src", new RegExp("1{64}"));
  await expect(pdf).toHaveAttribute("src", new RegExp("1{64}"));
  fixture.state.refined = true;
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("signflow:project-artifacts-changed", {
        detail: { version: 1, projectId: "42" },
      }),
    ),
  );
  await expect(card).toHaveAttribute("src", new RegExp("4{64}"));
  await expect(pdf).toHaveAttribute("src", new RegExp("4{64}"));
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
  expect(errors).toEqual([]);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
]) {
  test(`saved review images retain complete left proposal cards at ${viewport.width}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
    await page.routeWebSocket(/example\.supabase\.co/, (socket) =>
      socket.close(),
    );
    const fixture = await installFixture(page, false, false, false, true);
    await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
    await expect(
      page.getByText("Concept A", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByLabel("Linked map labels", { exact: true }),
    ).toHaveCount(3);
    for (const label of [
      "Measurement diagram",
      "Cross-section detail",
      "Per-element dimensions",
      "Colors",
      "Options",
      "Sign elements",
    ])
      await expect(
        page.getByRole("switch", { name: label, exact: true }),
      ).toHaveCount(3);
    await expect(
      page.getByAltText("Concept A Day preview", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("Linked map labels", { exact: true }).first().focus();
    await expect(
      page.getByLabel("Linked map labels", { exact: true }).first(),
    ).toBeFocused();
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    );
    if (!fits) {
      const overflow = await page.evaluate(() =>
        Array.from(document.querySelectorAll("body *"))
          .map((el) => ({
            tag: el.tagName,
            className: typeof el.className === "string" ? el.className : "",
            left: el.getBoundingClientRect().left,
            right: el.getBoundingClientRect().right,
            width: el.getBoundingClientRect().width,
          }))
          .filter((el) => el.right > innerWidth + 1)
          .slice(0, 20),
      );
      fixture.state.reviewImages = false;
      await page.reload();
      const acceptedBaselineFits = await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      );
      await writeFile(
        testInfo.outputPath("overflow-baseline.json"),
        JSON.stringify({ viewport, overflow, acceptedBaselineFits }),
      );
    }
    expect(fits).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    const toolbarContainsActions = await page
      .locator(".topbar-custom")
      .evaluate((bar) => {
        const bounds = bar.getBoundingClientRect();
        return Array.from(bar.querySelectorAll("button,a")).every((action) => {
          const rect = action.getBoundingClientRect();
          return (
            rect.width === 0 ||
            rect.height === 0 ||
            (rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1)
          );
        });
      });
    expect(toolbarContainsActions).toBe(true);
    await page
      .locator(".topbar-custom")
      .screenshot({ path: testInfo.outputPath("toolbar.png") });
    await page.reload();
    await expect(
      page.getByRole("switch", { name: "Sign elements", exact: true }),
    ).toHaveCount(3);
      await page.mouse.move(viewport.width - 24, 100);
    expect(errors).toEqual([]);
    expect(fixture.writes).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath("left-cards.png"),
      fullPage: true,
    });
  });
}

test("Build Proposal displays the selected estimate and retains the total when toggled", async ({
  page,
}) => {
  const fixture = await installFixture(page);
  await openProposal(page);
  const pricing = page.locator("[data-proposal-page]").filter({
    hasText: "Pricing breakdown",
  });
  const toggle = page.getByRole("switch", { name: "Include pricing page" });
  await expect(page.getByText("Concept A · Budgetary estimate $2,325.00")).toBeVisible();
  await expect(pricing).toContainText("$2,325.00");
  await toggle.click();
  await expect(pricing).toHaveCount(0);
  await toggle.click();
  await expect(pricing).toContainText("$2,325.00");
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("the editor builds concepts from generated mockups without business writes", async ({
  page,
}) => {
  const fixture = await installFixture(page);
  await openProposal(page);
  await expect(page.getByText(/3 selected mockups/)).toBeVisible();
  await expect(
    page.getByText("Concept A", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByText("Main storefront", { exact: true }).first(),
  ).toBeVisible();
  const images = page.locator('img[alt="Day mockup"]');
  await expect(images).toHaveCount(inputs.length);
  for (const [index, input] of inputs.entries()) {
    await expect(images.nth(index)).toHaveAttribute(
      "src",
      `/api/projects/${projectId}/assets/${input.dayHash}`,
    );
  }
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("Build Proposal preserves the selected sign and photo", async ({
  page,
}) => {
  const fixture = await installFixture(page);
  await page.goto(
    `${baseUrl}/projects/${projectId}/mockups/new?signId=8&photoId=73`,
  );
  await page
    .getByRole("button", { name: "Build Proposal", exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/projects/${projectId}/proposal\\?signId=8&photoId=73$`),
  );
  await expect(
    page.getByRole("heading", { name: "Proposal Editor" }),
  ).toBeVisible();
  await expect(
    page.getByText("Concept B", { exact: true }).first(),
  ).toBeVisible();
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("only an existing persisted proposal shows Edit Proposal", async ({
  page,
}) => {
  const fixture = await installFixture(page, true);
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await expect(
    page.getByRole("button", { name: "Edit Proposal", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Build Proposal", exact: true }),
  ).toHaveCount(0);
  await openProposal(page, "Edit Proposal");
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("the editor renders concept specs and honors specification toggles", async ({
  page,
}) => {
  const fixture = await installFixture(page, false, true);
  await openProposal(page);
  await expect(
    page.getByText("Concept A", { exact: true }).first(),
  ).toBeVisible();
  const options = page.getByRole("switch", { name: "Options", exact: true });
  await expect(options).toHaveCount(3);
  await expect(options.nth(1)).toHaveAttribute("aria-checked", "false");
  await options.nth(1).click();
  await expect(options.nth(1)).toHaveAttribute("aria-checked", "true");
  await expect(options.first()).toHaveAttribute("aria-checked", "false");
  const second = page.locator("[data-proposal-page]").filter({
    has: page.locator('img[alt="Day mockup"]'),
  }).nth(1);
  await expect(second).toContainText("Flush Mount");
  const notes = page.getByRole("textbox", { name: "Notes / terms" });
  await notes.fill("Net 30");
  await expect(notes).toHaveValue("Net 30");
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const) {
  test(`proposal editor stays usable at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const fixture = await installFixture(page, false, true);
    await openProposal(page);
    await expect(
      page.getByRole("heading", { name: "Proposal Editor" }),
    ).toBeVisible();
    await expect(
      page.getByRole("complementary", { name: "Proposal Controls" }),
    ).toBeVisible();
    const days = page.locator('img[alt="Day mockup"]');
    await expect(days).toHaveCount(inputs.length);
    for (const day of await days.all()) await expect(day).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() =>
        Math.max(0, document.documentElement.scrollWidth - innerWidth),
      ),
    ).toBe(0);
    await mkdir(".scratch/proposal-builder-preview/implementation", {
      recursive: true,
    });
    await page.screenshot({
      path: `.scratch/proposal-builder-preview/implementation/proposal-${width}x${height}.png`,
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    ).toBe(true);
    expect(fixture.writes).toEqual([]);
    expect(fixture.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });
}


test("the open mockup editor replaces its displayed generation and estimate after a project change", async ({ page }) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) => socket.close());
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.frozenCards = true;
  const prices: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith("/budget-estimate"))
      prices.push(url.searchParams.get("generationId") ?? "");
  });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8&photoId=72`);
  const panel = page.locator("#mockup-proposal-details");
  await expect(panel).toContainText("$2,017.50");
  const notify = (id: string) => page.evaluate((projectId) =>
    window.dispatchEvent(new CustomEvent("signflow:project-artifacts-changed", {
      detail: { version: 1, projectId },
    })), id);
  fixture.state.refined = true;
  await notify("43");
  expect(prices).toEqual(["88"]);
  await notify("42");
  await expect.poll(() => prices.at(-1)).toBe("91");
  await expect(panel).toContainText("$2,017.50");
  await expect(page.locator('img[src*="' + "4".repeat(64) + '"]').first()).toBeVisible();
  await page.route("**/api/projects/42/mockup", route =>
    route.fulfill({ status: 403, json: { code: "PROJECT_ACCESS_DENIED" } }));
  await notify("42");
  await expect(panel).toHaveCount(0);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("an executed agreement keeps the Deal Won status on Save again without publishing", async ({ page }) => {
  const fixture = await installFixture(page, true);
  let saved: unknown = null;
  await page.route("**/api/projects/42/budget-estimate*", async (route) => {
    if (route.request().method() === "PUT") {
      saved = route.request().postDataJSON();
      return route.fulfill({ json: { ok: true } });
    }
    await route.fulfill({ json: { saved } });
  });
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await page.getByRole("button", { name: "Calculate", exact: true }).click();
  await expect(page.getByText("Budgetary estimate from saved pricing")).toBeVisible();
  fixture.state.executed = true;
  await page.goto(`${baseUrl}/projects/${projectId}/proposal`);
  await expect(page.getByText(/Concept A · Budgetary estimate/).first()).toBeVisible();
  await page.getByRole("button", { name: "Save proposal", exact: true }).click();
  await expect(page.getByText(/Proposal saved · status: Deal Won/)).toBeVisible();
  expect(fixture.writes).toEqual([]);
});

test("a saved estimate reopens automatically after a slow or transient read without asking to calculate again", async ({ page }) => {
  await page.routeWebSocket(/example\.supabase\.co/, (socket) => socket.close());
  const fixture = await installFixture(page, false, false, false, true);
  fixture.state.frozenCards = true;
  const saves: unknown[] = [];
  let reads = 0;
  let unavailable = false;
  let retryReads = 0;
  let visible = true;
  let slow = false;
  let release!: () => void;
  const waiting = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/projects/42/budget-estimate*", async (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      saves.push(request.postDataJSON());
      return route.fulfill({ json: { ok: true } });
    }
    const query = Object.fromEntries(new URL(request.url()).searchParams);
    if (query.photoId === "73") {
      expect(query.generationId).toBe("89");
      return route.fulfill({ json: { saved: null } });
    }
    if (query.photoId === "74") {
      expect(query).toEqual({ signId: "9", photoId: "74", generationId: "90" });
      return route.fulfill({ json: { saved: null } });
    }
    expect(query).toEqual({ signId: "8", photoId: "72", generationId: "88" });
    if (unavailable) {
      retryReads++;
      return route.fulfill({ status: 503, json: {} });
    }
    if (slow) {
      if (++reads === 1) return route.fulfill({ status: 503, json: {} });
      await waiting;
    }
    await route.fulfill({ json: { saved: visible ? saves.at(-1) ?? null : null } });
  });
  const url = `${baseUrl}/projects/${projectId}/mockups/new?signId=8&photoId=`;
  await page.goto(url + "72");
  const panel = page.getByRole("region", { name: "Price estimate" });
  const calculate = panel.getByRole("button", { name: "Calculate", exact: true });
  const checkSaved = async () => {
    await expect(panel).toContainText("Budgetary estimate from saved pricing");
    await expect(panel).toContainText("$2,017.50");
    await expect(panel).not.toContainText("Not saved");
    await expect(panel.getByRole("button", { name: "View details" })).toBeVisible();
    await expect(calculate).toHaveCount(0);
  };
  await calculate.click();
  await checkSaved();
  slow = true;
  await page.reload();
  try {
    await expect.poll(() => reads).toBe(2);
    await expect(panel).toContainText("Loading saved estimate");
    await expect(panel).not.toContainText(/Calculate a budgetary estimate|unavailable|Not saved/);
    await expect(calculate).toHaveCount(0);
  } finally {
    slow = false;
    release();
  }
  await checkSaved();
  unavailable = true;
  await page.reload();
  const retry = panel.getByRole("button", { name: "Retry loading estimate" });
  await expect(retry).toBeVisible();
  expect(retryReads).toBe(2);
  await expect(calculate).toHaveCount(0);
  await expect(panel).not.toContainText("Calculate a budgetary estimate");
  unavailable = false;
  await retry.click();
  await checkSaved();
  // A dimensional-letter design is outside the Channel Letters price book.
  await page.goto(url + "73");
  await expect(panel).toContainText("Price estimate unavailable");
  await expect(retry).toHaveCount(0);
  await expect(panel).not.toContainText("$2,017.50");
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=9&photoId=74`);
  await expect(panel).toContainText("Not saved");
  await expect(panel).not.toContainText("$2,017.50");
  visible = false;
  await page.goto(url + "72");
  await expect(panel).toContainText("Not saved");
  visible = true;
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent("signflow:project-artifacts-changed", {
      detail: { version: 1, projectId: "42" },
    })),
  );
  await checkSaved();
  await page.reload();
  await checkSaved();
  expect(saves).toHaveLength(1);
  expect(fixture.unexpected).toEqual([]);
});

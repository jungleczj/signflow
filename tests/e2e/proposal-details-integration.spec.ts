import { mkdir } from "node:fs/promises";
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
) {
  await addCookieHeader(
    page.context(),
    "sb-cqgahycxekkmjgowwldo-auth-token.0=proposal-ui-local-fixture",
  );
  const state = {
    region: "TX",
    city: "Austin",
    status: 200,
    published,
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
    if (url.pathname === `/api/projects/${projectId}/local-sign-codes`) {
      if (url.searchParams.get("refresh") === "1")
        state.onlineRefreshes += 1;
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
            current_milestone: state.published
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
                accuracy: "FIELD_CALIBRATED",
                pixels_per_inch: input.ppi,
                real_length_inches: input.width / input.ppi,
                verification_error_percent: 0,
                dimensionKind: index ? "HEIGHT" : "WIDTH",
                coreMeasurement: true,
                created_at: timestamp,
              })),
              artworks: photos.map((input) => ({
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
              generatedMockups: photos.map((input) => ({
                photoVersionId: input.photoId,
                activeCleanupVersionId: null,
                latestJobId: input.jobId,
                latestStatus: "SUCCEEDED",
                latestCreatedAt: timestamp,
                currentJobId: input.jobId,
                currentCleanupVersionId: null,
                currentAt: timestamp,
                dayAsset: {
                  contentHash: input.dayHash,
                  mimeType: "image/svg+xml",
                  widthPixels: 120,
                  heightPixels: 80,
                  createdAt: timestamp,
                },
                nightAsset: null,
              })),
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
      await fulfill({
        job: {
          id: input.jobId,
          status: "SUCCEEDED",
          cleanupVersionId: null,
          dayUrl: `/api/projects/${projectId}/assets/${input.dayHash}`,
          nightUrl: null,
          nightView: false,
          artworkVersionId: input.artworkId,
          placement: {
            centerX: 0.5,
            centerY: 0.5,
            widthRatio: input.widthRatio,
            heightRatio: input.heightRatio,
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
                        mount: "Flush Mount",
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
                    artworkElements: pricingTextOnly ? [] : [
                      {
                        artworkVersionId: input.artworkId,
                        sourceHash: input.artworkHash,
                        placement: {
                          centerX: 0.5,
                          centerY: 0.2,
                          widthRatio: 0.5,
                          rotationDegrees: 0,
                        },
                        bounds: { x: 0.025, y: 0.05, width: 0.75, height: 0.2 },
                        spec: {
                          signType: "Channel Letters",
                          fabrication: "Fabricate selected artwork",
                          material: "Acrylic",
                          mounting: "Raceway Mount",
                          lighting: "Halo",
                          face: { enabled: true, color: { source: "ARTWORK" } },
                          return: {
                            enabled: true,
                            color: { source: "ARTWORK" },
                          },
                          led: { enabled: true, color: { source: "ARTWORK" } },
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
          errorCode: null,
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
                : image(400, 100, "#123456", true)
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
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  const trigger = page.getByRole("button", { name: label, exact: true });
  await expect(trigger).toBeVisible();
  await expect(page.locator("[data-proposal-details]")).toHaveCount(0);
  await trigger.focus();
  await page.keyboard.press("Enter");
  const panel = page.locator("#mockup-proposal-details");
  await expect(panel).toBeVisible();
  await expect(panel).toBeFocused();
  await expect(
    panel.locator("svg").getByText("Illumination: Halo", { exact: true }),
  ).toBeVisible();
  return panel;
}

test("Calculate uses the saved price book for a text-only channel letter budget", async ({ page }) => {
  const fixture = await installFixture(page, false, true, true);
  const panel = await openProposal(page);
  const calculate = panel.getByRole("button", { name: "Calculate", exact: true });
  await expect(calculate).toBeEnabled();
  await calculate.click();
  await expect(panel).toContainText("Budgetary estimate from saved pricing");
  await expect(panel.getByRole("button", { name: "View details" })).toBeVisible();
  await panel.getByRole("button", { name: "View details" }).click();
  await expect(panel.getByRole("dialog", { name: "Pricing details" })).toContainText(
    "pricing book v2",
  );
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("Calculate includes configured artwork in the channel sign budget", async ({ page }) => {
  const fixture = await installFixture(page, false, true);
  const panel = await openProposal(page);
  await panel.getByRole("button", { name: "Calculate", exact: true }).click();
  await expect(panel).toContainText("Budgetary estimate from saved pricing");
  await panel.getByRole("button", { name: "View details" }).click();
  await expect(panel.getByRole("dialog", { name: "Pricing details" })).toContainText(
    "Each artwork is priced as one fabrication unit.",
  );
  expect(fixture.writes).toEqual([]);
});

test("proposal cards follow real selected specs and project-state refresh without business writes", async ({
  page,
}) => {
  const fixture = await installFixture(page);
  const panel = await openProposal(page);
  await expect(
    panel.getByText("5 ft W × 1 ft 8 in H", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByText("FIELD_CALIBRATED", { exact: true }),
  ).toBeVisible();
  await expect(panel.locator("[data-sign-outline]")).toBeVisible();
  await expect(
    panel.locator('[data-dimension-lines="front"] path'),
  ).toHaveCount(2);
  await expect(
    panel.locator('[data-dimension-lines="section"] path'),
  ).toHaveCount(1);
  expect(
    await panel
      .locator("[data-proposal-details] > section")
      .evaluateAll((sections) =>
        sections.map((section) =>
          section.querySelector("h2")?.textContent?.trim(),
        ),
      ),
  ).toEqual([
    "Sign Specifications",
    "Price estimate",
    "Local Sign Codes",
    "Details",
  ]);
  await expect(
    panel
      .getByRole("img", { name: "Front view of Main storefront" })
      .locator("image"),
  ).toHaveAttribute(
    "data-artwork-source",
    new RegExp(`${inputs[0].artworkHash}\\?download=1`),
  );
  await expect(
    panel
      .getByRole("img", { name: "Front view of Main storefront" })
      .locator("image"),
  ).toHaveAttribute("href", /^blob:/);
  expect(fixture.artworkReads).toContain("?download=1");
  await expect(
    panel.getByText("Price estimate unavailable", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Calculate", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Build Proposal", exact: true }),
  ).toBeVisible();
  const codes = panel.locator("[data-state-code]");
  await expect(codes).toHaveAttribute("data-state-code", "TX");
  await expect(codes).toContainText("Austin, TX");
  const reads = fixture.state.reads;
  fixture.state.region = "PA";
  fixture.state.city = "Pittsburgh";
  await codes.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect.poll(() => fixture.state.onlineRefreshes).toBeGreaterThan(0);
  await expect(codes).toHaveAttribute("data-state-code", "PA");
  await expect(codes).toContainText("Pittsburgh, PA");
  await expect(codes).not.toContainText("Austin, TX");
  expect(fixture.state.reads).toBeGreaterThan(reads);
  await page
    .getByRole("button", { name: "View Main storefront, photo 2", exact: true })
    .click();
  await expect(
    panel
      .locator("svg")
      .getByText("Illumination: Non-illuminated", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByText("1 ft 8 in W × 1 ft 3 in H", { exact: true }),
  ).toBeVisible();
  await expect(codes).toHaveAttribute("data-state-code", "PA");
  await page
    .getByRole("button", { name: "View Side entrance, photo 1", exact: true })
    .click();
  await expect(
    panel.locator("svg").getByText("Mounting: Backer Mount", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByText("1 ft 8 in W × 9 in H", { exact: true }),
  ).toBeVisible();
  await expect(codes).toHaveAttribute("data-state-code", "PA");
  fixture.state.region = "";
  await codes.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(codes).toHaveAttribute("data-state-code", "");
  await expect(codes).toContainText("Sign location required");
  await expect(codes.getByRole("link")).toHaveCount(0);
  fixture.state.region = "NY";
  fixture.state.city = "Albany";
  fixture.state.status = 500;
  await codes.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(codes.getByRole("alert")).toContainText(
    "Archived sign rules could not be loaded",
  );
  await expect(codes).toHaveAttribute("data-state-code", "");
  await expect(codes.getByRole("link")).toHaveCount(0);
  fixture.state.status = 200;
  await codes.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(codes).toHaveAttribute("data-state-code", "NY");
  await expect(codes).toContainText("Albany, NY");
  const readsBeforeFocus = fixture.state.reads;
  fixture.state.region = "UT";
  fixture.state.city = "Salt Lake City";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(codes).toHaveAttribute("data-state-code", "UT");
  await expect(codes).toContainText("Salt Lake City, UT");
  await expect(codes).not.toContainText("Albany, NY");
  expect(fixture.state.reads).toBeGreaterThan(readsBeforeFocus);
  fixture.state.region = "CA";
  fixture.state.city = "Fontana";
  await codes.getByRole("button", { name: "Refresh", exact: true }).click();
  await expect(codes).toHaveAttribute("data-state-code", "CA");
  await expect(codes).toContainText("Fontana, CA");
  await expect(codes).not.toContainText("Local review required");
  await expect(codes).toContainText("100");
  await expect(codes).toContainText("150");
  expect(
    await codes
      .locator("details")
      .evaluate((element) => (element as HTMLDetailsElement).open),
  ).toBe(false);
  await codes.screenshot({
    path: ".scratch/local-sign-codes-research/concise-fontana-2026-11-22.png",
  });
  await codes.getByText("Rules & official sources", { exact: true }).click();
  await expect(
    codes.getByRole("link", { name: /Fontana/ }).first(),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Build Proposal", exact: true }),
  ).toBeVisible();
  await expect(page.locator("[data-proposal-details]")).toHaveCount(0);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("only an existing persisted proposal shows Edit Proposal", async ({
  page,
}) => {
  const fixture = await installFixture(page, true);
  const panel = await openProposal(page, "Edit Proposal");
  await expect(
    panel.getByRole("heading", { name: "Sign Specifications", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Build Proposal", exact: true }),
  ).toHaveCount(0);
  expect(fixture.writes).toEqual([]);
  expect(fixture.unexpected).toEqual([]);
});

test("measures each sign separately and preserves only its scoped fabrication draft", async ({
  page,
}) => {
  const fixture = await installFixture(page, false, true);
  await page.goto(`${baseUrl}/projects/${projectId}/mockups/new?signId=8`);
  await page
    .getByRole("button", { name: "Build Proposal", exact: true })
    .click();
  const panel = page.locator("#mockup-proposal-details");
  await expect(panel.locator("[data-sign-outline]")).toHaveCount(2);
  await expect(
    panel.getByText("3 ft W × 5.4 in H", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByText("5 ft W × 8 in H", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByText("5 ft W × 1 ft 8 in H", { exact: true }),
  ).toHaveCount(0);
  const crops = await panel
    .locator('svg[role="img"] > svg')
    .evaluateAll((svgs) => svgs.map((svg) => svg.getAttribute("viewBox")));
  expect(new Set(crops).size).toBe(2);
  const depth = panel.getByRole("textbox", { name: "Depth (in)", exact: true });
  const material = panel.getByRole("textbox", {
    name: "Return material",
    exact: true,
  });
  await expect(
    panel.getByRole("img", { name: /Construction section/ }),
  ).toContainText("CHANNEL SHAPE (BETA)");
  await depth.fill("6");
  await material.fill("Aluminum");
  await expect(
    panel.getByText("Saved in this browser", { exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByRole("img", { name: /Construction section/ }),
  ).toContainText("6 in");
  await expect(
    panel.getByRole("img", { name: /Construction section/ }),
  ).toContainText("Aluminum");
  await page.reload();
  await page
    .getByRole("button", { name: "Build Proposal", exact: true })
    .click();
  await expect(depth).toHaveValue("6");
  await expect(material).toHaveValue("Aluminum");
  await page
    .getByRole("button", { name: "View Main storefront, photo 2", exact: true })
    .click();
  await expect(depth).toHaveValue("");
  await expect(material).toHaveValue("");
  await page
    .getByRole("button", { name: "View Main storefront, photo 1", exact: true })
    .click();
  await expect(depth).toHaveValue("6");
  await depth.fill("-2");
  await expect(depth).toHaveAttribute("aria-invalid", "true");
  await expect(panel.getByRole("alert")).toContainText("positive depth");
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
  test(`proposal integration stays usable at ${width}x${height}`, async ({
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
    const panel = await openProposal(page);
    await expect(panel.locator("[data-sign-outline]")).toHaveCount(2);
    await expect(panel.locator("[data-sign-outline]").first()).toBeVisible();
    await expect(panel.locator("[data-state-code]")).toHaveAttribute(
      "data-state-code",
      "TX",
    );
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() =>
        Math.max(0, document.documentElement.scrollWidth - innerWidth),
      ),
    ).toBe(0);
    const nav = page.locator(width >= 768 ? ".sidebar" : ".mobile-nav");
    const before = await nav.boundingBox();
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const after = await nav.boundingBox();
    expect(after?.y).toBe(before?.y);
    if (width < 768)
      expect(Math.round((after?.y ?? 0) + (after?.height ?? 0))).toBe(height);
    await page.evaluate(() => scrollTo(0, 0));
    await mkdir(".scratch/proposal-builder-preview/implementation", {
      recursive: true,
    });
    await page.screenshot({
      path: `.scratch/proposal-builder-preview/implementation/proposal-${width}x${height}.png`,
      fullPage: true,
    });
    const refresh = panel
      .locator("[data-state-code]")
      .getByRole("button", { name: "Refresh", exact: true });
    await refresh.focus();
    await expect(refresh).toBeFocused();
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

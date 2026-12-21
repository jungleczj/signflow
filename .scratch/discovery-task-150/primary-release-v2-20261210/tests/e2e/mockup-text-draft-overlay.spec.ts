import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test, type Locator, type Page } from "playwright/test";
import { installTextFixture, textInput } from "./fixtures/mockup-text";
import { prepareMockupTextComposition } from "../../apps/web/src/lib/projects/mockup-text-prepare";

const dayHash = "d".repeat(64);
const dayUrl = `/api/projects/42/assets/${dayHash}`;
const evidence = resolve(
  ".scratch/mockup-editor/evaluation/text-draft-overlay-2026-11-14",
);
type PreparedText = Awaited<ReturnType<typeof prepareMockupTextComposition>>;

async function savedTextDraftFixture(page: Page, frozen?: PreparedText) {
  return installTextFixture(page, true, async (route) => {
    const request = route.request();
    if (request.method() !== "GET") return false;
    const url = new URL(request.url());
    if (url.pathname === "/api/projects/42/mockup") {
      await route.fulfill({
        json: {
          workspace: {
            projectId: "42",
            organizationId: "7",
            signs: [
              {
                id: "8",
                name: "Main storefront",
                photos: ["72", "73"].map((id, index) => ({
                  id,
                  cleanupSessionId: null,
                  activeCleanupVersionId: null,
                  content_hash: (index ? "b" : "a").repeat(64),
                  mime_type: "image/svg+xml",
                  width_pixels: 400,
                  height_pixels: 300,
                  created_at: "2026-11-14T00:00:00Z",
                })),
                artworks: [
                  {
                    id: "13",
                    photo_version_id: "72",
                    content_hash:
                      frozen?.composition.artworkHash ?? "c".repeat(64),
                    mime_type: "image/svg+xml",
                    width_pixels: frozen?.composition.widthPixels ?? 400,
                    height_pixels: frozen?.composition.heightPixels ?? 300,
                    created_at: "2026-11-14T00:00:00Z",
                  },
                ],
                measurements: [],
                cleanups: [],
                concepts: [],
                generatedMockups: [
                  {
                    photoVersionId: "72",
                    activeCleanupVersionId: null,
                    latestJobId: "44",
                    latestStatus: "SUCCEEDED",
                    latestCreatedAt: "2026-11-14T00:00:00Z",
                    currentJobId: "44",
                    currentCleanupVersionId: null,
                    currentAt: "2026-11-14T00:00:00Z",
                    dayAsset: {
                      contentHash: dayHash,
                      mimeType: "image/png",
                      widthPixels: 400,
                      heightPixels: 300,
                      createdAt: "2026-11-14T00:00:00Z",
                    },
                    nightAsset: null,
                  },
                ],
              },
            ],
          },
          capabilities: {
            imageCleanup: { available: true, code: "AVAILABLE" },
          },
        },
      });
      return true;
    }
    if (url.pathname.startsWith("/api/projects/42/mockup/generation")) {
      await route.fulfill({
        json: {
          job: {
            id: "44",
            cleanupVersionId: null,
            status: "SUCCEEDED",
            dayUrl,
            nightUrl: null,
            artworkVersionId: "13",
            ...(frozen
              ? {
                  spec: frozen.spec,
                  placement: frozen.placement,
                  nightView: false,
                }
              : {}),
            errorCode: null,
          },
        },
      });
      return true;
    }
    if (url.pathname.endsWith(`/assets/${dayHash}`)) {
      await route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#c7d4df"/><path d="M20 250V80H380V250M40 250V140H130V250M150 140H350V230" fill="none" stroke="#354657" stroke-width="8"/><path d="M60 80H340V120H60Z" fill="#263b53"/></svg>',
      });
      return true;
    }
    if (
      frozen &&
      url.pathname.endsWith(`/assets/${frozen.composition.artworkHash}`)
    ) {
      await route.fulfill({ contentType: "image/svg+xml", body: frozen.svg });
      return true;
    }
    return false;
  });
}

const textOverlay = (page: Page) =>
  page.locator('[data-artwork-id^="text-line:"] img');

async function decodedPngPixels(image: Locator, color?: readonly number[]) {
  return image.evaluate((element: HTMLImageElement, expectedColor) => {
    if (
      !element.complete ||
      !element.naturalWidth ||
      !element.src.startsWith("data:image/png")
    )
      return null;
    const canvas = document.createElement("canvas");
    canvas.width = element.naturalWidth;
    canvas.height = element.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(element, 0, 0);
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let opaquePixels = 0;
    let coloredPixels = 0;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index + 3]! < 128) continue;
      opaquePixels += 1;
      if (
        expectedColor?.every(
          (value, channel) => Math.abs(data[index + channel]! - value) <= 2,
        )
      )
        coloredPixels += 1;
    }
    return {
      width: canvas.width,
      height: canvas.height,
      opaquePixels,
      coloredPixels,
    };
  }, color);
}

async function visiblePng(image: Locator, color?: readonly number[]) {
  await expect(image).toBeVisible();
  await expect
    .poll(async () => (await decodedPngPixels(image))?.opaquePixels ?? 0)
    .toBeGreaterThan(20);
  if (color)
    await expect
      .poll(
        async () => (await decodedPngPixels(image, color))?.coloredPixels ?? 0,
      )
      .toBeGreaterThan(20);
  return decodedPngPixels(image, color);
}

function captureReadOnly(page: Page) {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    if (
      new URL(request.url()).pathname.startsWith("/api/") &&
      request.method() !== "GET"
    )
      requests.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  return { errors, requests };
}

async function savedAfter(page: Page) {
  const after = page.getByRole("img", { name: "After cleanup", exact: true });
  await expect(after).toHaveAttribute("src", new RegExp(dayHash));
  await expect
    .poll(() =>
      after.evaluate(
        (image: HTMLImageElement) => image.complete && image.naturalWidth > 0,
      ),
    )
    .toBe(true);
  return { image: after, source: (await after.getAttribute("src"))! };
}

async function openZoom(page: Page) {
  await page.locator("[data-photo-frame]").hover();
  const open = page.getByRole("button", {
    name: "Open enlarged photo",
    exact: true,
  });
  await expect(open).toHaveCSS("pointer-events", "auto");
  await open.click();
  const dialog = page.getByTestId("photo-zoom-dialog");
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByAltText("After image, day view", { exact: true }),
  ).toHaveAttribute("src", new RegExp(dayHash));
  return dialog;
}

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
]) {
  test(`a new text draft overlays saved 3D at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const captured = captureReadOnly(page);
    const writes = await savedTextDraftFixture(page);
    const after = await savedAfter(page);
    await expect(textOverlay(page)).toHaveCount(0);
    await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
    await textInput(page).fill("Oak & Pine");
    const preview = textOverlay(page);
    await visiblePng(preview);
    const originalPreview = await preview.getAttribute("src");
    await textInput(page).fill("NEW COFFEE");
    await expect(preview).not.toHaveAttribute("src", originalPreview!);
    await page.getByLabel("Line 1 Face color", { exact: true }).fill("#c21d4f");
    const pixels = await visiblePng(preview, [194, 29, 79]);
    await expect(after.image).toHaveAttribute("src", after.source);
    await mkdir(evidence, { recursive: true });
    await page
      .locator("[data-photo-frame]")
      .screenshot({ path: resolve(evidence, `canvas-${width}x${height}.png`) });
    const zoom = await openZoom(page);
    const zoomPixels = await visiblePng(
      zoom.locator('img[src^="data:image/png"]'),
      [194, 29, 79],
    );
    await zoom.screenshot({
      path: resolve(evidence, `zoom-${width}x${height}.png`),
    });
    await page
      .getByRole("button", { name: "Close enlarged photo", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Delete line 1", exact: true })
      .click();
    await expect(textOverlay(page)).toHaveCount(0);
    await expect(after.image).toHaveAttribute("src", after.source);
    const emptyZoom = await openZoom(page);
    await expect(emptyZoom.locator('img[src^="data:image/png"]')).toHaveCount(
      0,
    );
    await page
      .getByRole("button", { name: "Close enlarged photo", exact: true })
      .click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    ).toBe(true);
    expect(captured.errors).toEqual([]);
    expect(captured.requests).toEqual([]);
    expect(writes).toEqual([]);
    await writeFile(
      resolve(evidence, `${width}x${height}.json`),
      `${JSON.stringify(
        {
          environment:
            "isolated API fixture; no real account, database or model",
          viewport: { width, height },
          savedAfterSourceUnchanged: true,
          inputPreview: pixels,
          zoomPreview: zoomPixels,
          deletionClearsCanvasAndZoom: true,
          overflow: false,
          errors: captured.errors,
          requests: captured.requests,
          writes,
        },
        null,
        2,
      )}\n`,
    );
  });
}

test("text drafts restore on reload and remain isolated when switching photos", async ({
  page,
}) => {
  const captured = captureReadOnly(page);
  const writes = await savedTextDraftFixture(page);
  await savedAfter(page);
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await textInput(page).fill("PHOTO A DRAFT");
  await visiblePng(textOverlay(page));
  await page.reload();
  await expect(textInput(page)).toHaveValue("PHOTO A DRAFT");
  await savedAfter(page);
  await visiblePng(textOverlay(page));
  await page
    .getByRole("button", { name: "View Main storefront, photo 2", exact: true })
    .click();
  await expect(textInput(page)).toHaveCount(0);
  await expect(textOverlay(page)).toHaveCount(0);
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await textInput(page).fill("PHOTO B DRAFT");
  await visiblePng(textOverlay(page));
  await page
    .getByRole("button", { name: "View Main storefront, photo 1", exact: true })
    .click();
  await expect(textInput(page)).toHaveValue("PHOTO A DRAFT");
  await savedAfter(page);
  await visiblePng(textOverlay(page));
  expect(captured.errors).toEqual([]);
  expect(captured.requests).toEqual([]);
  expect(writes).toEqual([]);
});

test("unchanged frozen text is not duplicated over saved 3D, but edited text and color preview", async ({
  page,
}) => {
  const captured = captureReadOnly(page);
  const frozen = await prepareMockupTextComposition({
    photoWidth: 400,
    photoHeight: 300,
    textLines: [
      {
        id: "frozen-line",
        text: "FROZEN TEXT",
        signType: "Channel Letters",
        fontFamily: "Inter",
        fontWeight: 400,
        outline: 0,
        spacing: 0,
        lighting: "Halo",
        mount: "Flush Mount",
        material: "Acrylic",
        faceColor: "#448822",
        returnColor: "#111111",
        ledColor: "#FFFFFF",
        placement: {
          centerX: 0.5,
          centerY: 0.25,
          widthRatio: 0.5,
          rotationDegrees: 0,
        },
      },
    ],
    artworkElements: [],
  });
  const writes = await savedTextDraftFixture(page, frozen);
  const after = await savedAfter(page);
  await expect(textInput(page)).toHaveValue("FROZEN TEXT");
  await expect(textOverlay(page)).toHaveCount(0);
  const originalZoom = await openZoom(page);
  await expect(originalZoom.locator('img[src^="data:image/png"]')).toHaveCount(
    0,
  );
  await page
    .getByRole("button", { name: "Close enlarged photo", exact: true })
    .click();
  await textInput(page).fill("EDITED TEXT");
  await visiblePng(textOverlay(page), [68, 136, 34]);
  await textInput(page).fill("FROZEN TEXT");
  await expect(textOverlay(page)).toHaveCount(0);
  await page.getByLabel("Line 1 Face color", { exact: true }).fill("#c21d4f");
  await visiblePng(textOverlay(page), [194, 29, 79]);
  await page.getByLabel("Line 1 Face color", { exact: true }).fill("#448822");
  await expect(textOverlay(page)).toHaveCount(0);
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await textInput(page, 2).fill("ADDED LINE");
  await expect(textOverlay(page)).toHaveCount(1);
  await visiblePng(textOverlay(page));
  await page
    .getByRole("button", { name: "Delete line 2", exact: true })
    .click();
  await expect(textOverlay(page)).toHaveCount(0);
  await page.reload();
  await expect(textInput(page)).toHaveValue("FROZEN TEXT");
  await expect(textOverlay(page)).toHaveCount(0);
  await expect(
    page.getByRole("img", { name: "After cleanup", exact: true }),
  ).toHaveAttribute("src", after.source);
  expect(captured.errors).toEqual([]);
  expect(captured.requests).toEqual([]);
  expect(writes).toEqual([]);
});

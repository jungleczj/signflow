import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { expect, test, type Page, type Route } from "playwright/test";
import { installTextFixture, textInput } from "./fixtures/mockup-text";
import {
  handleMockupTextPreparation,
  type MockupTextPreparationDependencies,
} from "../../apps/web/src/lib/projects/mockup-text-prepare";
import {
  handleProjectAssetUpload,
  type ProjectAssetHttpDependencies,
} from "../../apps/web/src/lib/projects/project-assets";
import {
  handleMockupGenerationStart,
  type MockupGenerationCommand,
  type MockupGenerationStatus,
} from "../../apps/web/src/lib/projects/mockup-generation-http";
import { verifyMockupTextGeneration } from "../../apps/web/src/lib/projects/mockup-text-generation-verify";

// Real preparation, upload validation and generation HTTP handlers; storage and
// queue are isolated in memory. This fixture never calls a cloud DB or model.
async function generationFixture(
  page: Page,
  saved = false,
  withArtwork = true,
) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      !message.text().includes("Failed to load resource")
    )
      errors.push(message.text());
  });
  const logo =
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><path fill="#264A65" d="M4 4H76V36H4Z"/></svg>';
  const hash = (value: string) =>
    createHash("sha256").update(value).digest("hex");
  const assets = new Map([[hash(logo), logo]]);
  const artworkRecords = [
    {
      id: "13",
      photo_version_id: "72",
      content_hash: hash(logo),
      mime_type: "image/svg+xml",
      width_pixels: 80,
      height_pixels: 40,
      created_at: "2026-11-01T00:00:00Z",
    },
  ];
  if (!withArtwork) artworkRecords.splice(0);
  const writes: string[] = [],
    preparationBodies: unknown[] = [];
  const uploads: Parameters<ProjectAssetHttpDependencies["recordAsset"]>[0][] =
    [];
  const commands: MockupGenerationCommand[] = [];
  const jobs = new Map<string, MockupGenerationStatus>();
  let current: MockupGenerationStatus | null = saved
    ? {
        id: "44",
        cleanupVersionId: null,
        status: "SUCCEEDED",
        dayUrl: "/api/projects/42/assets/" + "d".repeat(64),
        nightUrl: null,
        artworkVersionId: "13",
        errorCode: null,
      }
    : null;
  if (current) jobs.set(current.id, current);
  let holdPreparation: (() => Promise<void>) | null = null;
  let failNextStart = false;
  let completionStatus: "SUCCEEDED" | "MANUAL_REVIEW" = "SUCCEEDED";
  const workspace = () => ({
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
          mime_type: "image/png",
          width_pixels: 400,
          height_pixels: 300,
          created_at: `2026-11-01T00:0${index}:00Z`,
        })),
        artworks: artworkRecords,
        measurements: [],
        cleanups: [],
        concepts: [],
        generatedMockups: current
          ? [
              {
                photoVersionId: "72",
                activeCleanupVersionId: null,
                latestJobId: current.id,
                latestStatus: current.status,
                latestCreatedAt: "2026-11-13T00:00:00Z",
                currentJobId:
                  current.status === "SUCCEEDED" ? current.id : null,
                currentCleanupVersionId: null,
                currentAt: "2026-11-13T00:00:00Z",
                dayAsset:
                  current.status === "SUCCEEDED"
                    ? {
                        contentHash: "d".repeat(64),
                        mimeType: "image/png",
                        widthPixels: 400,
                        heightPixels: 300,
                        createdAt: "2026-11-13T00:00:00Z",
                      }
                    : null,
                nightAsset: null,
              },
            ]
          : [],
      },
    ],
  });
  const preparation: MockupTextPreparationDependencies = {
    verifiedActorUserId: async () => "actor",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "actor",
      role: "owner",
    }),
    loadWorkspace: async () => workspace(),
    downloadAsset: async ({ assetHash }) =>
      new Blob([assets.get(assetHash) ?? "missing"], { type: "image/svg+xml" }),
  };
  async function fulfill(route: Route, response: Response) {
    await route.fulfill({
      status: response.status,
      contentType: response.headers.get("content-type") ?? "application/json",
      body: await response.text(),
    });
  }
  const blocked = await installTextFixture(page, withArtwork, async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (
      url.pathname === "/api/projects/42/mockup" &&
      request.method() === "GET"
    ) {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          workspace: workspace(),
          capabilities: {
            imageCleanup: { available: true, code: "AVAILABLE" },
          },
        }),
      });
      return true;
    }
    if (url.pathname.endsWith("/mockup/text-composition")) {
      preparationBodies.push(request.postDataJSON());
      if (holdPreparation) await holdPreparation();
      await fulfill(
        route,
        await handleMockupTextPreparation(
          new Request(request.url(), {
            method: "POST",
            body: request.postData(),
          }),
          "42",
          preparation,
        ),
      );
      return true;
    }
    if (
      url.pathname === "/api/projects/project-assets" &&
      request.method() === "POST"
    ) {
      writes.push("upload");
      const body = request.postDataBuffer()!;
      await fulfill(
        route,
        await handleProjectAssetUpload(
          new Request(request.url(), {
            method: "POST",
            headers: request.headers(),
            body: new Uint8Array(body),
          }),
          {
            ...preparation,
            storeAsset: async (input) => {
              assets.set(
                input.objectPath.split("/").at(-1)!,
                new TextDecoder().decode(input.bytes),
              );
              return "CREATED";
            },
            recordAsset: async (input) => {
              uploads.push(input);
              expect(input.uploadMode).toBe("APPEND");
              expect(input.expectedCurrentGenerationId).toBe(
                current?.id ?? null,
              );
              artworkRecords.push({
                id: "95",
                photo_version_id: input.photoVersionId!,
                content_hash: input.assetHash,
                mime_type: input.contentType,
                width_pixels: input.widthPixels!,
                height_pixels: input.heightPixels!,
                created_at: "2026-11-13T00:00:00Z",
              });
              current = null;
              return { assetVersionId: "95", replayed: false };
            },
          },
        ),
      );
      return true;
    }
    if (url.pathname.endsWith("/mockup/generation")) {
      if (request.method() === "GET") {
        const job = url.searchParams.get("jobId")
          ? (jobs.get(url.searchParams.get("jobId")!) ?? null)
          : url.searchParams.get("photoVersionId") === "73"
            ? null
            : current?.status === "SUCCEEDED"
              ? current
              : null;
        await route.fulfill({
          contentType: "application/json",
          body: JSON.stringify({ job }),
        });
        return true;
      }
      writes.push("generate");
      if (failNextStart) {
        failNextStart = false;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ code: "MOCKUP_AI_REQUEST_FAILED" }),
        });
        return true;
      }
      await fulfill(
        route,
        await handleMockupGenerationStart(
          new Request(request.url(), {
            method: "POST",
            headers: request.headers(),
            body: request.postData(),
          }),
          "42",
          {
            verifiedActorUserId: async () => "actor",
            verifyTextComposition: async (input) =>
              verifyMockupTextGeneration(
                {
                  ...input.command,
                  actorUserId: input.actorUserId,
                  projectId: input.projectId,
                },
                preparation,
              ),
            startJob: async (input) => {
              commands.push(input.command);
              current = {
                id: "20",
                status: completionStatus,
                cleanupVersionId: null,
                dayUrl: "/api/projects/42/assets/" + "d".repeat(64),
                nightUrl: null,
                placement: input.command.placement,
                spec: input.command.spec,
                artworkVersionId: input.command.artworkVersionId,
                nightView: input.command.nightView,
                errorCode:
                  completionStatus === "MANUAL_REVIEW"
                    ? "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED"
                    : null,
              };
              jobs.set("20", current);
              return { id: "20", status: "QUEUED", replayed: false };
            },
            readJob: async () => null,
            scheduleJob: () => {},
          },
        ),
      );
      return true;
    }
    if (url.pathname.includes("/assets/")) {
      const svg = assets.get(url.pathname.split("/").at(-1)!);
      if (svg) {
        await route.fulfill({ contentType: "image/svg+xml", body: svg });
        return true;
      }
    }
    return false;
  });
  return {
    writes,
    blocked,
    preparationBodies,
    uploads,
    commands,
    assets,
    artworkRecords,
    errors,
    failNextStart: () => {
      failNextStart = true;
    },
    reviewNext: () => {
      completionStatus = "MANUAL_REVIEW";
    },
    hold: (callback: () => Promise<void>) => {
      holdPreparation = callback;
    },
  };
}
async function addLine(page: Page, text: string, line = 1) {
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await textInput(page, line).fill(text);
  await page
    .getByRole("combobox", { name: `Line ${line} sign type`, exact: true })
    .selectOption("Channel Letters");
}
const generate = (page: Page) =>
  page.getByRole("button", { name: /^(Generate Mockup|Update Mockup)$/ });

test("text generation: two independent rows and Logo pass real preparation/upload/start verification and saved reload", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  await addLine(page, "OAK & PINE");
  await page.getByLabel("Line 1 Face color", { exact: true }).fill("#448822");
  await addLine(page, "COFFEE", 2);
  await page.getByLabel("Line 2 Face color", { exact: true }).fill("#cc4411");
  await page
    .getByRole("combobox", { name: "Line 2 lighting", exact: true })
    .selectOption("Non-illuminated");
  await page
    .getByRole("combobox", { name: "Line 2 material", exact: true })
    .selectOption("Aluminum");
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  await expect(generate(page)).toBeEnabled();
  expect(fixture.writes).toEqual(["upload", "generate"]);
  expect(fixture.blocked).toEqual([]);
  const composition = fixture.commands[0]!.spec.composition!;
  expect(
    composition.textLines.map((line) => [
      line.text,
      line.faceColor,
      line.lighting,
      line.material,
    ]),
  ).toEqual([
    ["OAK & PINE", "#448822", "Halo", "Acrylic"],
    ["COFFEE", "#CC4411", "Non-illuminated", "Aluminum"],
  ]);
  expect(composition.artworkElements.map((a) => a.artworkVersionId)).toEqual([
    "13",
  ]);
  expect(fixture.artworkRecords.map((a) => a.id)).toEqual(["13", "95"]);
  expect(fixture.uploads[0]!.idempotencyKey).toBe(
    `text-${composition.artworkHash}-new`,
  );
  expect(fixture.assets.get(composition.artworkHash)).toContain("<path");
  expect(fixture.assets.get(composition.artworkHash)).not.toContain("<text");
  await expect(page.locator('[class*="artworkCard"]')).toHaveCount(1);
  // Simulate another browser without a local draft: restore from the immutable job.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) localStorage.removeItem(key);
  });
  await page.reload();
  await expect(textInput(page)).toHaveValue("OAK & PINE");
  await expect(textInput(page, 2)).toHaveValue("COFFEE");
  await expect(
    page.getByRole("combobox", { name: "Line 2 material", exact: true }),
  ).toHaveValue("Aluminum");
  await expect(page.locator('[class*="artworkCard"]')).toHaveCount(1);
  expect(fixture.writes).toEqual(["upload", "generate"]);
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(2);
  expect(fixture.commands[1]!.spec.composition).toEqual(composition);
  expect(fixture.writes).toEqual(["upload", "generate", "generate"]);
  expect(fixture.errors).toEqual([]);
  const evidence =
    ".scratch/mockup-editor/evaluation/text-generation-2026-11-13";
  await mkdir(evidence, { recursive: true });
  await page.screenshot({
    path: `${evidence}/saved-reload.png`,
    fullPage: true,
  });
  await writeFile(
    `${evidence}/local-flow.json`,
    JSON.stringify(
      {
        scope:
          "local real HTTP handlers; in-memory persistence/queue; no cloud or paid model",
        writes: fixture.writes,
        composition,
        placement: fixture.commands[0]!.placement,
      },
      null,
      2,
    ),
  );
});

test("text generation: Add Text generates without an uploaded Logo or an extra Artwork card", async ({
  page,
}) => {
  const fixture = await generationFixture(page, false, false);
  await page.getByRole("button", { name: "+ Add Text", exact: true }).click();
  await textInput(page).fill("OAK");
  await page
    .getByRole("combobox", { name: "Line 1 sign type", exact: true })
    .selectOption("Channel Letters");
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  await expect(generate(page)).toBeEnabled();
  expect(fixture.commands[0]!.spec.composition!.artworkElements).toEqual([]);
  await expect(page.locator('[class*="artworkCard"]')).toHaveCount(0);
  await page.reload();
  await expect(textInput(page)).toHaveValue("OAK");
  await expect(page.locator('[class*="artworkCard"]')).toHaveCount(0);
  expect(fixture.errors).toEqual([]);
});

test("text generation: a failed start retains its draft and retry reuses its uploaded composition after reload", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  fixture.failNextStart();
  await addLine(page, "OAK");
  await generate(page).click();
  await expect.poll(() => fixture.writes).toEqual(["upload", "generate"]);
  await expect(generate(page)).toBeEnabled();
  await expect(textInput(page)).toHaveValue("OAK");
  await page.reload();
  await expect(textInput(page)).toHaveValue("OAK");
  await expect(page.locator('[class*="artworkCard"]')).toHaveCount(1);
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  expect(
    fixture.commands[0]!.spec.composition!.artworkElements.map(
      (a) => a.artworkVersionId,
    ),
  ).toEqual(["13"]);
  expect(fixture.uploads).toHaveLength(1);
  expect(fixture.writes).toEqual(["upload", "generate", "generate"]);
  expect(fixture.errors).toEqual([]);
});

test("text generation: keep current cancels before upload; explicit replacement keeps the expected generation guard", async ({
  page,
}) => {
  const fixture = await generationFixture(page, true);
  await addLine(page, "OAK");
  await generate(page).click();
  await page
    .getByRole("button", { name: "Keep Current Mockup", exact: true })
    .click();
  await expect(generate(page)).toBeEnabled();
  expect(fixture.writes).toEqual([]);
  await expect(textInput(page)).toHaveValue("OAK");
  await generate(page).click();
  await page
    .getByRole("button", { name: "Replace Artwork", exact: true })
    .click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  expect(fixture.uploads[0]!.expectedCurrentGenerationId).toBe("44");
});

test("text generation: a photo change during preparation never uploads or queues the other photo's draft", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  fixture.hold(() => held);
  await addLine(page, "OAK");
  await generate(page).click();
  await expect.poll(() => fixture.preparationBodies.length).toBe(1);
  await page
    .getByRole("button", { name: "View Main storefront, photo 2", exact: true })
    .click();
  release();
  await expect(textInput(page)).toHaveCount(0);
  await page
    .getByRole("button", { name: "View Main storefront, photo 1", exact: true })
    .click();
  await expect(textInput(page)).toHaveValue("OAK");
  expect(fixture.writes).toEqual([]);
});

test("text generation: review candidates display and reload their text without the removed color-review controls", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  fixture.reviewNext();
  await addLine(page, "OAK");
  await generate(page).click();
  const after = page.getByAltText("After cleanup", { exact: true });
  await expect(after).toHaveAttribute("src", new RegExp("d{64}"));
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(textInput(page)).toHaveValue("OAK");
  await expect(after).toHaveAttribute("src", new RegExp("d{64}"));
  for (const label of [
    "Review DAY candidate",
    "Review NIGHT candidate",
    "Save reviewed mockup",
  ])
    await expect(
      page.getByRole(label.startsWith("Review") ? "link" : "button", {
        name: label,
        exact: true,
      }),
    ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Delete line 1", exact: true })
    .click();
  await expect(after).toHaveAttribute("src", new RegExp("d{64}"));
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(2);
  expect(fixture.commands[1]!.spec.composition).toBeUndefined();
  expect(fixture.commands[1]!.artworkVersionId).toBe("13");
  expect(fixture.uploads).toHaveLength(1);
  expect(fixture.errors).toEqual([]);
});

test("card generation: one text row submits only itself despite another unfinished row and Logo", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  await addLine(page, "OAK");
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await textInput(page, 2).fill("UNFINISHED");
  await page
    .getByRole("button", { name: "Generate mockup for line 1", exact: true })
    .click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  const composition = fixture.commands[0]!.spec.composition!;
  expect(composition.textLines.map((line) => line.text)).toEqual(["OAK"]);
  expect(composition.artworkElements).toEqual([]);
  expect(composition.textLines[0]!.placement.centerX).toBeCloseTo(0.5);
  await expect(textInput(page, 2)).toHaveValue("UNFINISHED");
  expect(fixture.errors).toEqual([]);
});

test("card generation: artwork bypasses unrelated unfinished text", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await textInput(page).fill("UNFINISHED");
  await page
    .getByRole("button", { name: "Generate mockup for artwork 1", exact: true })
    .click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  expect(fixture.commands[0]!.artworkVersionId).toBe("13");
  expect(fixture.commands[0]!.placement.centerX).toBeCloseTo(0.25);
  expect(fixture.commands[0]!.placement.widthRatio).toBeCloseTo(0.31);
  expect(fixture.commands[0]!.spec.composition).toBeUndefined();
  expect(fixture.preparationBodies).toEqual([]);
  expect(fixture.uploads).toEqual([]);
  await expect(textInput(page)).toHaveValue("UNFINISHED");
  expect(fixture.errors).toEqual([]);
});

test("card generation: a pure text row uses real preparation, SVG upload and generation handlers", async ({
  page,
}) => {
  const fixture = await generationFixture(page, false, false);
  await page.getByRole("button", { name: "+ Add Text", exact: true }).click();
  const button = page.getByRole("button", {
    name: "Generate mockup for line 1",
    exact: true,
  });
  await expect(button).toBeDisabled();
  await textInput(page).fill("OAK & PINE");
  await page
    .getByRole("combobox", { name: "Line 1 sign type", exact: true })
    .selectOption("Channel Letters");
  await button.click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  expect(fixture.writes).toEqual(["upload", "generate"]);
  const composition = fixture.commands[0]!.spec.composition!;
  expect(composition.textLines.map((line) => line.text)).toEqual([
    "OAK & PINE",
  ]);
  expect(composition.artworkElements).toEqual([]);
  expect(fixture.assets.get(composition.artworkHash)).toContain("<path");
  expect(fixture.errors).toEqual([]);
});

test("saved 3D result stays visible when a text draft is added, changed and restored after reload", async ({
  page,
}) => {
  const fixture = await generationFixture(page, true);
  const after = page.getByAltText("After cleanup", { exact: true });
  const savedHash = new RegExp("d".repeat(64));
  await expect(after).toHaveAttribute("src", savedHash);
  await addLine(page, "UNGENERATED DRAFT");
  await expect(after).toHaveAttribute("src", savedHash);
  await textInput(page).fill("CHANGED DRAFT");
  await expect(after).toHaveAttribute("src", savedHash);
  await page.reload();
  await expect(textInput(page)).toHaveValue("CHANGED DRAFT");
  await expect(after).toHaveAttribute("src", savedHash);
  await page.locator("[data-photo-frame]").hover();
  await page
    .getByRole("button", { name: "Open enlarged photo", exact: true })
    .click();
  await expect(
    page.getByAltText("After image, day view", { exact: true }),
  ).toHaveAttribute("src", savedHash);
  expect(fixture.writes).toEqual([]);
  expect(fixture.errors).toEqual([]);
});

for (const family of [
  "Anton",
  "Bebas Neue",
  "Lobster",
  "Pacifico",
  "Alfa Slab One",
]) {
  test(`display font ${family}: real browser font, exact paths and single-row generation`, async ({
    page,
  }) => {
    const fixture = await generationFixture(page, false, false);
    await addLine(page, "Oak & Pine");
    await page
      .getByRole("button", { name: "Line 1 font weight 700", exact: true })
      .click();
    await page
      .getByRole("combobox", { name: "Line 1 font", exact: true })
      .selectOption(family);
    await expect(
      page.getByRole("button", { name: "Line 1 font weight 400", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("button", { name: "Line 1 font weight 700", exact: true }),
    ).toBeDisabled();
    await expect
      .poll(() =>
        page.evaluate(async (family) => {
          await document.fonts.load(`400 100px "${family}"`, "Oak & Pine");
          return [...document.fonts].some(
            (font) =>
              font.family.replaceAll('"', "") === family &&
              font.status === "loaded",
          );
        }, family),
      )
      .toBe(true);
    await page
      .getByRole("button", { name: "Generate mockup for line 1", exact: true })
      .click();
    await expect.poll(() => fixture.commands.length).toBe(1);
    const line = fixture.commands[0]!.spec.composition!.textLines[0]!;
    expect(line.fontFamily).toBe(family);
    expect(line.fontWeight).toBe(400);
    expect(line.pathHash).toMatch(/^[a-f0-9]{64}$/);
    expect(fixture.writes).toEqual(["upload", "generate"]);
    await page.reload();
    await expect(
      page.getByRole("combobox", { name: "Line 1 font", exact: true }),
    ).toHaveValue(family);
    expect(fixture.errors).toEqual([]);
  });
}

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
]) {
  test(`card buttons viewport ${width}x${height}: layout, focus and reduced motion`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const fixture = await generationFixture(page);
    await addLine(page, "OAK & PINE");
    const artwork = page.getByRole("button", {
      name: "Generate mockup for artwork 1",
      exact: true,
    });
    const text = page.getByRole("button", {
      name: "Generate mockup for line 1",
      exact: true,
    });
    for (const button of [artwork, text]) {
      await expect(button).toBeEnabled();
      await button.focus();
      await expect(button).toBeFocused();
      const bounds = await button.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);
    await text.focus();
    await page.keyboard.press("Enter");
    await expect.poll(() => fixture.commands.length).toBe(1);
    expect(fixture.commands[0]!.spec.composition!.textLines[0]!.text).toBe(
      "OAK & PINE",
    );
    expect(fixture.commands[0]!.spec.composition!.artworkElements).toEqual([]);
    expect(fixture.errors).toEqual([]);
    const folder =
      ".scratch/mockup-editor/evaluation/card-generation-2026-11-13";
    await mkdir(folder, { recursive: true });
    await page
      .locator('section[aria-label="Composition"]')
      .screenshot({ path: `${folder}/composition-${width}x${height}.png` });
  });
}

test("single text generation failure keeps the other row's 2D preview and draft", async ({
  page,
}) => {
  const fixture = await generationFixture(page, false, false);
  await addLine(page, "OAK");
  await addLine(page, "PINE", 2);
  const row2 = await page
    .getByRole("article", { name: "Line 2", exact: true })
    .getAttribute("data-line-id");
  const preview = page.locator(`[data-artwork-id="text-line:${row2}"]`);
  await expect(preview).toBeVisible();
  fixture.failNextStart();
  await page
    .getByRole("button", { name: "Generate mockup for line 1", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Mockup could not be started" }),
  ).toBeVisible();
  await expect(textInput(page, 2)).toHaveValue("PINE");
  await expect(preview).toBeVisible();
  expect(fixture.uploads).toHaveLength(1);
  expect(fixture.errors).toEqual([]);
});

test("text card generation does not overwrite the Artwork fabrication settings", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  await addLine(page, "OAK");
  await page
    .getByRole("combobox", { name: "Line 1 lighting", exact: true })
    .selectOption("Non-illuminated");
  await page
    .getByRole("combobox", { name: "Line 1 material", exact: true })
    .selectOption("Aluminum");
  await page
    .getByRole("button", { name: "Generate mockup for line 1", exact: true })
    .click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  await expect(generate(page)).toBeEnabled();
  await page
    .getByRole("button", { name: "Generate mockup for artwork 1", exact: true })
    .click();
  await expect.poll(() => fixture.commands.length).toBe(2);
  expect(fixture.commands[1]!.spec.lighting).toBe("Halo");
  expect(fixture.commands[1]!.spec.material).toBe("Acrylic");
  expect(fixture.commands[1]!.artworkVersionId).toBe("13");
  expect(fixture.errors).toEqual([]);
});

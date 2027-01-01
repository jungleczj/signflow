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
  withNightResult = false,
) {
  // The in-memory queue has no Realtime backend, including after a reload.
  await page.routeWebSocket(/^wss:\/\/example\.supabase\.co\/realtime\//, (socket) =>
    socket.close(),
  );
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
  const startAttempts: MockupGenerationCommand[] = [];
  let cardSchemaAvailable = true;
  const jobs = new Map<string, MockupGenerationStatus>();
  const cardResultHash = (id: string) => hash(`fixture-card-result:${id}`);
  let nextJobId = saved ? 45 : 20;
  let current: MockupGenerationStatus | null = saved
    ? {
        id: "44",
        cleanupVersionId: null,
        status: "SUCCEEDED",
        dayUrl: "/api/projects/42/assets/" + "d".repeat(64),
        nightUrl: null,
        artworkVersionId: "13",
        renderedArtworkVersionIds: ["13"], renderedTextLineIds: [],
        errorCode: null,
      }
    : null;
  if (current) jobs.set(current.id, current);
  let latest = current;
  const savedTextAssets = new Map<string, string>();
  let holdPreparation: (() => Promise<void>) | null = null;
  let failNextStart = false;
  let completionStatus: "SUCCEEDED" | "MANUAL_REVIEW" | "FAILED" = "SUCCEEDED";
  let reviewErrorCode = "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED";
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
        generatedMockups: latest
          ? [
              {
                photoVersionId: "72",
                activeCleanupVersionId: null,
                latestJobId: latest.id,
                latestStatus: latest.status,
                latestCreatedAt: "2026-11-13T00:00:00Z",
                currentJobId: current?.id ?? null,
                currentCleanupVersionId: null,
                currentAt: "2026-11-13T00:00:00Z",
                dayAsset: current?.dayUrl
                  ? {
                      contentHash: current.dayUrl.split("/").at(-1)!,
                      mimeType: "image/png",
                      widthPixels: 400,
                      heightPixels: 300,
                      createdAt: "2026-11-13T00:00:00Z",
                    }
                  : null,
                nightAsset: current?.nightUrl ? {
                  contentHash: current.nightUrl.split("/").at(-1)!,
                  mimeType:"image/png",widthPixels:400,heightPixels:300,
                  createdAt:"2026-11-13T00:00:00Z",
                } : null,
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
            generateMockups: true,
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
              expect(input.uploadMode).toBe(
                current ? "KEEP_CURRENT_APPEND" : "APPEND",
              );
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
              startAttempts.push(input.command);
              if (!cardSchemaAvailable && input.command.cardUpdate)
                throw new Error("MOCKUP_SCHEMA_NOT_DEPLOYED");
              const card = input.command.cardUpdate;
              if (card && card.expectedCurrentJobId !== (current?.id ?? null))
                throw new Error("MOCKUP_GENERATION_CURRENT_CONFLICT");
              if (card?.kind === "text")
                expect(card.id).toBe(
                  input.command.spec.composition?.textLines[0]?.id,
                );
              if (card?.kind === "artwork")
                expect(card.id).toBe(input.command.artworkVersionId);
              commands.push(input.command);
              const id = String(nextJobId++);
              const dayHash = card ? cardResultHash(id) : "d".repeat(64);
              const textLines = new Map(
                current?.cardTextLines?.map((line) => [line.id, line]),
              );
              if (card?.kind === "batch") {
                for (const line of input.command.spec.composition!.textLines) {
                  textLines.set(line.id,line);savedTextAssets.set(line.id,input.command.artworkVersionId);
                }
              }
              if (card?.kind === "text") {
                textLines.set(
                  card.id,
                  input.command.spec.composition!.textLines[0]!,
                );
                if (completionStatus === "SUCCEEDED")
                  savedTextAssets.set(card.id, input.command.artworkVersionId);
              } else if (!card && completionStatus === "SUCCEEDED") {
                savedTextAssets.clear();
              }
              const result: MockupGenerationStatus = {
                id,
                status: completionStatus,
                cleanupVersionId: null,
                dayUrl:
                  completionStatus === "FAILED"
                    ? null
                    : `/api/projects/42/assets/${dayHash}`,
                nightUrl: withNightResult && input.command.nightView && completionStatus === "SUCCEEDED"
                  ? "/api/projects/42/assets/" + "e".repeat(64) : null,
                placement: input.command.placement,
                spec: input.command.spec,
                artworkVersionId: input.command.artworkVersionId,
                nightView: input.command.nightView,
                renderedArtworkVersionIds: [...new Set([...(card ? current?.renderedArtworkVersionIds ?? [] : []),
                  ...(input.command.spec.composition?.artworkElements.map(e=>e.artworkVersionId) ?? (card?.kind === "text" ? [] : [input.command.artworkVersionId]))])],
                renderedTextLineIds: [...new Set([...(card ? current?.renderedTextLineIds ?? [] : []),
                  ...(input.command.spec.composition?.textLines.map(e=>e.id) ?? [])])],
                ...(card
                  ? {
                      cardTextLines: [...textLines.values()],
                      cardTextArtworkVersionIds: [...savedTextAssets.values()],
                    }
                  : {}),
                errorCode:
                  completionStatus === "MANUAL_REVIEW"
                    ? reviewErrorCode
                    : completionStatus === "FAILED"
                      ? "MOCKUP_SIGN_REGION_PROMPT_INVALID"
                      : null,
              };
              jobs.set(id, result);
              latest = result;
              if (completionStatus === "SUCCEEDED") current = result;
              return { id, status: "QUEUED", replayed: false };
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
    startAttempts,
    withoutCardSchema: () => {
      cardSchemaAvailable = false;
    },
    cardResultHash,
    assets,
    artworkRecords,
    errors,
    failNextStart: () => {
      failNextStart = true;
    },
    failNextRender: () => {
      completionStatus = "FAILED";
    },
    reviewNext: (code = "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED") => {
      completionStatus = "MANUAL_REVIEW";
      reviewErrorCode = code;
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

const cabinetType = "Cabinet/Lightbox Sign";
const cabinetEvidence = ".scratch/mockup-editor/evaluation/cabinet-local";
const cabinets = (page: Page) =>
  page.getByRole("region", { name: "Cabinet preview" });

async function captureSavedComposition(page: Page, name: string) {
  await page
    .getByRole("region", { name: "Composition", exact: true })
    .screenshot({
      path: `${cabinetEvidence}/saved-${name}.png`,
    });
}

async function chooseCabinetArtwork(page: Page) {
  await page
    .getByRole("button", { name: "Channel Letters", exact: true })
    .click();
  await page.getByRole("option", { name: cabinetType, exact: true }).click();
  await expect(
    cabinets(page).first().getByTestId("cabinet-opening"),
  ).toHaveText("70 × 22 in");
}

async function reloadSavedCabinets(page: Page, hash: string) {
  const after = page.getByAltText("After cleanup", { exact: true });
  await expect(after).toHaveAttribute("src", new RegExp(hash));
  await expect(page.getByTestId("mockup-generation-overlay")).toHaveCount(0);
  // The saved generation must carry the fabrication details independently of
  // the previous browser's cabinet, placement and text draft keys.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(after).toHaveAttribute("src", new RegExp(hash));
}

test("cabinet generation: bottom Generate rejects an invalid opening and submits the corrected artwork", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  await chooseCabinetArtwork(page);
  const panel = cabinets(page);
  const retainer = panel.getByLabel("Retainer", { exact: true });
  await retainer.fill("12");
  await expect(panel.getByRole("alert")).toBeVisible();
  await generate(page).click();
  await expect(
    page.getByText(
      "Check the cabinet dimensions, retainer and mount before generating.",
    ),
  ).toBeVisible();
  expect(fixture.writes).toEqual([]);
  await retainer.fill("2");
  await expect(panel.getByTestId("cabinet-opening")).toHaveText("68 × 20 in");
  // Hold the first job read so the in-memory queue cannot skip the pending UI.
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    /\/mockup\/generation\?jobId=20$/,
    async (route) => {
      await pending;
      await route.fallback();
    },
    { times: 1 },
  );
  try {
    await generate(page).click();
    await expect.poll(() => fixture.commands.length).toBe(1);
    const progress = page.getByTestId("mockup-generation-overlay");
    await expect(progress).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Generating mockup…", exact: true }),
    ).toBeDisabled();
    await progress.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `${cabinetEvidence}/generation-in-progress.png`,
    });
  } finally {
    release();
  }
  expect(fixture.commands[0]).toMatchObject({
    artworkVersionId: "13",
    spec: {
      signType: cabinetType,
      lighting: "Front-lit",
      mounting: "Flush Mount",
      cabinet: { width: 72, height: 24, trim: 2, light: "internal" },
    },
  });
  await reloadSavedCabinets(page, "d".repeat(64));
  await expect(retainer).toHaveValue("2");
  await captureSavedComposition(page, "artwork");
  await page.getByRole("button", { name: "Adjust 3D sign position and size" }).click();
  const handle = page.locator('[data-placement-kind="generated-sign"]');
  await expect(handle).toBeVisible();
  const frame = (await handle.boundingBox())!;
  const photo = (await page.getByRole("group", { name: "Generated 3D sign placement" }).boundingBox())!;
  expect(frame.width / frame.height).toBeCloseTo(72 / 24, 2);
  expect(frame.width / photo.width).toBeCloseTo(fixture.commands[0]!.placement.widthRatio, 3);
  await page.getByRole("button", { name: "Finish adjusting 3D sign" }).click();
  expect(fixture.writes).toEqual(["generate"]);
  expect(fixture.blocked).toEqual([]);
  expect(fixture.errors).toEqual([]);
});

test("cabinet generation: artwork card submits the box dimensions, internal LED, raceway and face transform", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  await chooseCabinetArtwork(page);
  const panel = cabinets(page);
  const field = (name: string) => panel.getByLabel(name, { exact: true });
  await field("Cabinet width").fill("96");
  await field("Cabinet height").fill("32");
  await field("Retainer").fill("2");
  await field("Depth").fill("9");
  await field("Material").selectOption("Polycarbonate");
  await field("Artwork scale").fill("78");
  await field("Artwork X").fill("-5");
  await field("Mount").selectOption("raceway");
  await field("Rail length").fill("102");
  await field("Rail depth").fill("3");
  const card = page.getByRole("button", {
    name: "Generate mockup for artwork 1",
    exact: true,
  });
  await card.click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  const first = fixture.commands[0]!;
  expect(first).toMatchObject({
    artworkVersionId: "13",
    cardUpdate: { kind: "artwork", id: "13", expectedCurrentJobId: null },
    spec: {
      signType: cabinetType,
      material: "Polycarbonate",
      lighting: "Front-lit",
      mounting: "Raceway Mount",
      led: { enabled: true },
      cabinet: {
        width: 96,
        height: 32,
        trim: 2,
        depth: 9,
        artScale: 78,
        artX: -5,
        light: "internal",
        mount: "raceway",
        railWidth: 102,
        railDepth: 3,
      },
    },
  });
  expect(first.spec.composition).toBeUndefined();
  expect(fixture.writes).toEqual(["generate"]);
  await reloadSavedCabinets(page, fixture.cardResultHash("20"));
  await expect(panel.getByTestId("cabinet-opening")).toHaveText("92 × 28 in");
  await expect(field("Rail length")).toHaveValue("102");
  await expect(field("Artwork scale")).toHaveValue("78");
  await captureSavedComposition(page, "artwork-card");
  await field("Lighting").selectOption("off");
  await card.click();
  await expect.poll(() => fixture.commands.length).toBe(2);
  await expect(
    page.getByAltText("After cleanup", { exact: true }),
  ).toHaveAttribute("src", new RegExp(fixture.cardResultHash("21")));
  expect(fixture.commands[1]).toMatchObject({
    cardUpdate: { kind: "artwork", id: "13", expectedCurrentJobId: "20" },
    spec: {
      lighting: "Non-illuminated",
      led: { enabled: false },
      cabinet: { ...first.spec.cabinet, light: "off" },
    },
  });
  expect(fixture.writes).toEqual(["generate", "generate"]);
  expect(fixture.blocked).toEqual([]);
  expect(fixture.errors).toEqual([]);
});

test("cabinet generation: a text card is frozen, verified and editable on a clean reload", async ({
  page,
}) => {
  const fixture = await generationFixture(page, false, false);
  await page.getByRole("button", { name: "+ Add Text", exact: true }).click();
  await textInput(page).fill("OAK");
  await page.getByLabel("Line 1 sign type").selectOption(cabinetType);
  const panel = cabinets(page);
  await panel.getByLabel("Cabinet width").fill("60");
  await panel.getByLabel("Cabinet height").fill("20");
  await panel.getByLabel("Retainer", { exact: true }).fill("1.5");
  await panel.getByLabel("Artwork Y").fill("7");
  await panel.getByLabel("Mount", { exact: true }).selectOption("backer");
  await panel.getByLabel("Backer width").fill("68");
  await panel.getByLabel("Backer thickness").fill("2");
  await page
    .getByRole("button", { name: "Generate mockup for line 1", exact: true })
    .click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  const command = fixture.commands[0]!;
  const composition = command.spec.composition!;
  expect(command.cardUpdate?.kind).toBe("text");
  expect(composition.artworkElements).toEqual([]);
  expect(composition.textLines).toMatchObject([
    {
      id: command.cardUpdate?.id,
      text: "OAK",
      signType: cabinetType,
      lighting: "Front-lit",
      mount: "Backer Mount",
      cabinet: {
        width: 60,
        height: 20,
        trim: 1.5,
        artY: 7,
        mount: "backer",
        boardWidth: 68,
        boardDepth: 2,
      },
    },
  ]);
  expect(composition.heightPixels).toBe(Math.ceil(composition.widthPixels / 3));
  expect(fixture.assets.has(composition.artworkHash)).toBe(true);
  expect(fixture.writes).toEqual(["upload", "generate"]);
  await reloadSavedCabinets(page, fixture.cardResultHash("20"));
  await expect(textInput(page)).toHaveValue("OAK");
  await expect(panel.getByTestId("cabinet-opening")).toHaveText("57 × 17 in");
  await expect(panel.getByLabel("Artwork Y")).toHaveValue("7");
  await expect(panel.getByLabel("Backer width")).toHaveValue("68");
  await captureSavedComposition(page, "text-card");
  await panel.getByLabel("Backer thickness").fill("3");
  await expect(panel.getByText("9 in", { exact: true })).toBeVisible();
  expect(fixture.writes).toEqual(["upload", "generate"]);
  expect(fixture.blocked).toEqual([]);
  expect(fixture.errors).toEqual([]);
});

test("cabinet generation: bottom Generate submits both cabinets with independent lights and restores both", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  await chooseCabinetArtwork(page);
  const artwork = cabinets(page).first();
  await artwork.getByLabel("Cabinet width").fill("90");
  await artwork.getByLabel("Artwork scale").fill("80");
  await artwork.getByLabel("Lighting", { exact: true }).selectOption("off");
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await textInput(page).fill("COFFEE");
  await page.getByLabel("Line 1 sign type").selectOption(cabinetType);
  await expect(cabinets(page)).toHaveCount(2);
  const text = cabinets(page).last();
  await text.getByLabel("Cabinet width").fill("54");
  await text.getByLabel("Cabinet height").fill("18");
  await text.getByLabel("Mount", { exact: true }).selectOption("raceway");
  await text.getByLabel("Rail length").fill("62");
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  const composition = fixture.commands[0]!.spec.composition!;
  expect(composition.artworkElements).toMatchObject([
    {
      artworkVersionId: "13",
      spec: {
        signType: cabinetType,
        lighting: "Non-illuminated",
        mounting: "Flush Mount",
        cabinet: { width: 90, height: 24, artScale: 80, light: "off" },
      },
    },
  ]);
  expect(composition.textLines).toMatchObject([
    {
      text: "COFFEE",
      signType: cabinetType,
      lighting: "Front-lit",
      mount: "Raceway Mount",
      cabinet: { width: 54, height: 18, railWidth: 62, light: "internal" },
    },
  ]);
  expect(fixture.preparationBodies).toHaveLength(1);
  expect(fixture.writes).toEqual(["upload", "generate"]);
  await reloadSavedCabinets(page, "d".repeat(64));
  await expect(cabinets(page)).toHaveCount(2);
  await expect(artwork.getByLabel("Lighting", { exact: true })).toHaveValue(
    "off",
  );
  await expect(artwork.getByLabel("Artwork scale")).toHaveValue("80");
  await expect(artwork.getByTestId("cabinet-opening")).toHaveText("88 × 22 in");
  await expect(text.getByLabel("Rail length")).toHaveValue("62");
  await expect(text.getByTestId("cabinet-opening")).toHaveText("52 × 16 in");
  await captureSavedComposition(page, "mixed");
  expect(fixture.writes).toEqual(["upload", "generate"]);
  expect(fixture.blocked).toEqual([]);
  expect(fixture.errors).toEqual([]);
});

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
    `text-keep:42:8:72:${composition.artworkHash}:new`,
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

test("text card generation failure preserves the saved Artwork 3D after upload and reload", async ({
  page,
}) => {
  const fixture = await generationFixture(page, true);
  fixture.failNextRender();
  const after = page.getByAltText("After cleanup", { exact: true });
  const savedHash = new RegExp("d".repeat(64));
  await expect(after).toHaveAttribute("src", savedHash);
  await addLine(page, "OAK");
  await page
    .getByRole("button", { name: "Generate mockup for line 1", exact: true })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "MOCKUP_SIGN_REGION_PROMPT_INVALID" }),
  ).toBeVisible();
  expect(fixture.writes).toEqual(["upload", "generate"]);
  expect(fixture.uploads[0]!.expectedCurrentGenerationId).toBe("44");
  await expect(after).toHaveAttribute("src", savedHash);
  await page.reload();
  await expect(after).toHaveAttribute("src", savedHash);
  await expect(textInput(page)).toHaveValue("OAK");
  expect(fixture.errors).toEqual([]);
});

test("card generation: preserved text upload followed by a missing card RPC keeps the saved 3D", async ({
  page,
}) => {
  const fixture = await generationFixture(page, true);
  fixture.withoutCardSchema();
  const after = page.getByAltText("After cleanup", { exact: true });
  const savedHash = new RegExp("d".repeat(64));
  await expect(after).toHaveAttribute("src", savedHash);
  await addLine(page, "OAK");
  await page
    .getByRole("button", { name: "Generate mockup for line 1", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({
      hasText:
        "Mockup generation is not available yet. Your saved image is unchanged.",
    }),
  ).toBeVisible();
  expect(fixture.uploads).toHaveLength(1);
  expect(fixture.uploads[0]).toMatchObject({
    uploadMode: "KEEP_CURRENT_APPEND",
    expectedCurrentGenerationId: "44",
  });
  expect(fixture.startAttempts).toHaveLength(1);
  expect(fixture.startAttempts[0]!.cardUpdate).toMatchObject({
    kind: "text",
    expectedCurrentJobId: "44",
  });
  expect(fixture.commands).toEqual([]);
  expect(fixture.writes).toEqual(["upload", "generate"]);
  await expect(after).toHaveAttribute("src", savedHash);
  await page.reload();
  await expect(after).toHaveAttribute("src", savedHash);
  await expect(textInput(page)).toHaveValue("OAK");
  expect(fixture.errors).toEqual([]);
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

test("text generation: review leaves the source and draft visible without showing the candidate", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  fixture.reviewNext();
  await addLine(page, "OAK");
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  await expect(page.getByTestId("mockup-generation-overlay")).toHaveCount(0);
  const after = page.getByAltText("After cleanup", { exact: true });
  await expect(after).toHaveAttribute("src", new RegExp("a{64}"));
  await expect(
    page.getByRole("status").filter({ hasText: "Mockup needs review" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Night", exact: true }),
  ).toBeDisabled();
  await page.reload();
  await expect(textInput(page)).toHaveValue("OAK");
  await expect(
    page.getByRole("status").filter({ hasText: "Mockup needs review" }),
  ).toHaveCount(0);
  await expect(after).toHaveAttribute("src", new RegExp("a{64}"));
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
  await expect(after).toHaveAttribute("src", new RegExp("a{64}"));
  await expect(textInput(page)).toHaveCount(0);
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(2);
  expect(fixture.commands[1]!.spec.composition).toBeUndefined();
  expect(fixture.commands[1]!.artworkVersionId).toBe("13");
  expect(fixture.uploads).toHaveLength(1);
  expect(fixture.errors).toEqual([]);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
]) {
  test(`text generation: screenshot review copy and controls stay removed at ${viewport.width}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    const fixture = await generationFixture(page);
    fixture.reviewNext("MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED");
    await addLine(page, "OAK");
    await generate(page).click();
    // The initial image is already visible while the generation button is disabled.
    // Wait for the actual quality gate before checking keyboard focus.
    await expect(page.getByRole("alert").filter({hasText:"stopped for a quality check"})).toBeVisible();
    await expect(generate(page)).toBeEnabled();
    const after = page.getByAltText("After cleanup", { exact: true });
    await expect(
      page.getByRole("status").filter({ hasText: "Mockup needs review" }),
    ).toHaveCount(0);
    await expect(after).toHaveAttribute("src", new RegExp("a{64}"));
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
    await expect(
      page.getByText("Open each available candidate image before saving it.", {
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(
      page.getByText(/^Review the DAY and NIGHT candidates:/),
    ).toHaveCount(0);
    await expect(generate(page)).toBeVisible();
    await expect(textInput(page)).toHaveValue("OAK");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(fixture.errors).toEqual([]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await generate(page).focus();
    await expect(generate(page)).toBeFocused();
    await page.screenshot({
      path: `.scratch/mockup-editor/evaluation/task60-public-status-2026-11-16/${viewport.width}x${viewport.height}.png`,
      fullPage: true,
    });
  });
}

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

for (const placement of [
  { name: "initial", x: 0.5, y: 0.35, width: 0.62 },
  { name: "saved", x: 0.25, y: 0.43, width: 0.31 },
]) {
  test(`card generation: artwork bypasses unrelated unfinished text and retains its ${placement.name} placement`, async ({
    page,
  }) => {
    if (placement.name === "saved") {
      await page.addInitScript(({ x, y, width }) => {
        localStorage.setItem(
          "signflow:mockup-artwork-placement:42:72",
          JSON.stringify({ "13": { x, y, width } }),
        );
      }, placement);
    }
    const fixture = await generationFixture(page);
    const artwork = page.locator('[data-artwork-id="13"]');
    const checkPlacement = () =>
      expect
        .poll(() =>
          artwork.evaluate((element) => ({
            x: parseFloat(element.style.left) / 100,
            y: parseFloat(element.style.top) / 100,
            width: parseFloat(element.style.width) / 100,
          })),
        )
        .toEqual({ x: placement.x, y: placement.y, width: placement.width });
    await checkPlacement();
    await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
    await textInput(page).fill("UNFINISHED");
    await expect(page.locator('[data-artwork-id^="text-line:"]')).toHaveCount(1);
    await checkPlacement();
    await page
      .getByRole("button", { name: "Generate mockup for artwork 1", exact: true })
      .click();
    await expect.poll(() => fixture.commands.length).toBe(1);
    expect(fixture.commands[0]!.artworkVersionId).toBe("13");
    expect(fixture.commands[0]!.cardUpdate).toEqual({
      kind: "artwork",
      id: "13",
      expectedCurrentJobId: null,
    });
    expect(fixture.commands[0]!.placement).toMatchObject({
      centerX: placement.x,
      centerY: placement.y,
      widthRatio: placement.width,
    });
    expect(fixture.commands[0]!.spec.composition).toBeUndefined();
    expect(fixture.preparationBodies).toEqual([]);
    expect(fixture.uploads).toEqual([]);
    await expect(textInput(page)).toHaveValue("UNFINISHED");
    expect(fixture.errors).toEqual([]);
  });
}

test("card generation: Artwork, text and Artwork update keep the saved parent across reloads", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  const after = page.getByAltText("After cleanup", { exact: true });
  const nightView = page.getByRole("switch", { name: "Generate night view" });
  await expect(nightView).toBeVisible();
  if ((await nightView.getAttribute("aria-checked")) === "true")
    await nightView.click();
  const logo = page.getByRole("button", {
    name: "Generate mockup for artwork 1",
    exact: true,
  });
  await logo.click();
  await expect(after).toHaveAttribute(
    "src",
    new RegExp(fixture.cardResultHash("20")),
  );
  await page.reload();
  await expect(after).toHaveAttribute(
    "src",
    new RegExp(fixture.cardResultHash("20")),
  );

  await addLine(page, "OAK");
  const lineId = await page
    .getByRole("article", { name: "Line 1", exact: true })
    .getAttribute("data-line-id");
  expect(lineId).toBeTruthy();
  await page
    .getByRole("button", { name: "Generate mockup for line 1", exact: true })
    .click();
  await expect(after).toHaveAttribute(
    "src",
    new RegExp(fixture.cardResultHash("21")),
  );
  await page.reload();
  await expect(after).toHaveAttribute(
    "src",
    new RegExp(fixture.cardResultHash("21")),
  );
  await expect(textInput(page)).toHaveValue("OAK");

  await logo.click();
  await expect.poll(() => fixture.commands.length).toBe(3);
  await expect(page.getByTestId("mockup-generation-overlay")).toHaveCount(0);
  await expect(after).toHaveAttribute(
    "src",
    new RegExp(fixture.cardResultHash("22")),
  );
  expect(fixture.commands.map((command) => command.cardUpdate)).toEqual([
    { kind: "artwork", id: "13", expectedCurrentJobId: null },
    { kind: "text", id: lineId, expectedCurrentJobId: "20" },
    { kind: "artwork", id: "13", expectedCurrentJobId: "21" },
  ]);
  expect(fixture.commands.map((command) => command.nightView)).toEqual([
    false,
    false,
    false,
  ]);
  // An accepted fixture result supplies saved text metadata even when the
  // most recent job is Artwork and the browser has no local drafts.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(after).toHaveAttribute(
    "src",
    new RegExp(fixture.cardResultHash("22")),
  );
  await expect(textInput(page)).toHaveValue("OAK");
  await expect(page.locator('[data-artwork-id^="text-line:"]')).toHaveCount(0);
  await expect(page.locator('[class*="artworkCard"]')).toHaveCount(1);
  const savedTextPlacement =
    fixture.commands[1].spec.composition.textLines[0].placement;
  const restoredTextPlacement = await page.evaluate((id) => {
    const entries = Object.entries(localStorage).find(([key]) =>
      key.startsWith("signflow:mockup-artwork-placement:"),
    );
    return entries ? JSON.parse(entries[1])[`text-line:${id}`] : null;
  }, lineId);
  expect(restoredTextPlacement).toEqual({
    x: savedTextPlacement.centerX,
    y: savedTextPlacement.centerY,
    width: savedTextPlacement.widthRatio,
  });
  expect(fixture.uploads[0]?.expectedCurrentGenerationId).toBe("20");
  expect(fixture.writes).toEqual([
    "generate",
    "upload",
    "generate",
    "generate",
  ]);
  expect(fixture.blocked).toEqual([]);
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

test("mixed composition review reload keeps white Artwork and purple text independent in the next generation", async ({
  page,
}) => {
  const fixture = await generationFixture(page);
  await page.getByLabel("Face color", { exact: true }).fill("#f5f5f5");
  await page.getByLabel("Return color", { exact: true }).fill("#2e6be5");
  await addLine(page, "OAK");
  await page.getByLabel("Line 1 Face color", { exact: true }).fill("#342bb6");
  await page.getByLabel("Line 1 Return color", { exact: true }).fill("#000000");
  fixture.reviewNext();
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  await expect(generate(page)).toBeEnabled();
  expect(
    fixture.commands[0]!.spec.composition!.artworkElements[0]!.spec.face.color,
  ).toEqual({ source: "CUSTOM", srgb: "#F5F5F5" });

  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("signflow:mockup-composition:"))
        localStorage.removeItem(key);
    }
  });
  await page.reload();
  await expect(page.getByLabel("Face color", { exact: true })).toHaveValue(
    "#f5f5f5",
  );
  await expect(page.getByLabel("Return color", { exact: true })).toHaveValue(
    "#2e6be5",
  );
  await expect(
    page.getByLabel("Line 1 Face color", { exact: true }),
  ).toHaveValue("#342bb6");
  await expect
    .poll(() =>
      page.evaluate(() =>
        JSON.parse(
          localStorage.getItem("signflow:mockup-composition:42:8:72") ?? "{}",
        ),
      ),
    )
    .toMatchObject({ faceColor: "#F5F5F5", returnColor: "#2E6BE5" });
  await page
    .getByRole("switch", { name: "Generate night view", exact: true })
    .click();
  await expect(
    page.getByRole("switch", { name: "Generate night view", exact: true }),
  ).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await expect(page.getByLabel("Face color", { exact: true })).toHaveValue(
    "#f5f5f5",
  );
  await expect(
    page.getByRole("switch", { name: "Generate night view", exact: true }),
  ).toHaveAttribute("aria-checked", "false");
  await generate(page).click();
  await expect.poll(() => fixture.commands.length).toBe(2);
  const second = fixture.commands[1]!;
  expect(second.nightView).toBe(false);
  expect(second.spec.composition!.textLines[0]!.faceColor).toBe("#342BB6");
  expect(second.spec.composition!.artworkElements[0]!.spec.face.color).toEqual({
    source: "CUSTOM",
    srgb: "#F5F5F5",
  });
  expect(
    second.spec.composition!.artworkElements[0]!.spec.return.color,
  ).toEqual({ source: "CUSTOM", srgb: "#2E6BE5" });
  expect(fixture.errors).toEqual([]);
});

test("bottom Generate converts every pending 2D card together and a later card Generate selects only that card", async ({page})=>{
 const fixture=await generationFixture(page,true);
 await addLine(page,"OAK");await addLine(page,"COFFEE",2);
 await generate(page).click();
 await expect.poll(()=>fixture.commands.length).toBe(1);
 expect(fixture.commands[0]!.cardUpdate).toEqual({kind:"batch",id:"all",expectedCurrentJobId:"44"});
 expect(fixture.commands[0]!.spec.composition?.textLines.map(line=>line.text)).toEqual(["OAK","COFFEE"]);
 expect(fixture.commands[0]!.spec.composition?.artworkElements).toEqual([]);
 await expect(generate(page)).toBeEnabled();
 await addLine(page,"OPEN",3);
 await page.getByRole("button",{name:"Generate mockup for line 3",exact:true}).click();
 await expect.poll(()=>fixture.commands.length).toBe(2);
 expect(fixture.commands[1]!.cardUpdate?.kind).toBe("text");
 expect(fixture.commands[1]!.spec.composition?.textLines.map(line=>line.text)).toEqual(["OPEN"]);
 expect(fixture.commands[1]!.cardUpdate?.expectedCurrentJobId).not.toBe("44");
 expect(fixture.errors).toEqual([]);
});

for (const mode of ["Window Graphics (Beta)", "Face replacement"] as const) {
  test(`sign toolbar submission: ${mode} persists its own construction`, async ({page}) => {
    const fixture = await generationFixture(page);
    await page.locator('[data-artwork-id="13"] [data-visible-artwork-bounds]').click();
    const toolbar = page.getByRole("toolbar", {name:"Sign editing"});
    await toolbar.getByLabel("Sign type",{exact:true}).selectOption(mode);
    if (mode === "Window Graphics (Beta)") {
      await toolbar.getByRole("button",{name:"Film",exact:true}).click();
      await toolbar.getByLabel("Film material").selectOption("perforated");
      await toolbar.getByLabel("Film width").fill("184");
      await toolbar.getByLabel("Film height").fill("130");
    } else {
      await expect(toolbar.getByLabel("Mount", {exact:true})).toHaveCount(0);
      await toolbar.getByLabel("Face color", {exact:true}).fill("#d0d0ff");
    }
    await page.getByRole("button", {name:"Generate mockup for artwork 1",exact:true}).click();
    await expect.poll(()=>fixture.commands.length).toBe(1);
    const spec = fixture.commands[0]!.spec;
    if(mode==="Face replacement") {
      expect(spec.cabinet).toMatchObject({mode:"face-replacement",light:"internal",trim:0,faceColor:"#D0D0FF"});
      expect(spec.film).toBeUndefined();
    } else {
      expect(spec.film).toEqual({material:"perforated",color:"#FFFFFF",width:184,height:130});
      expect(spec.lighting).toBe("Non-illuminated");
      expect(spec.cabinet).toBeUndefined();
    }
    await reloadSavedCabinets(page,fixture.cardResultHash("20"));
    if(mode==="Face replacement") {
      await expect(cabinets(page).getByLabel("Cabinet scope")).toHaveValue("face");
      await expect(cabinets(page).getByLabel("Mount",{exact:true})).toHaveCount(0);
    }
    expect(fixture.writes).toEqual(["generate"]);
    expect(fixture.errors).toEqual([]);
    expect(fixture.blocked).toEqual([]);
  });
}

test("sign toolbar submission: a text backer retains independent support geometry and color",async({page})=>{
  const fixture=await generationFixture(page,false,false);
  await page.getByRole("button",{name:"+ Add Text",exact:true}).click();
  await textInput(page).fill("CAFE");
  await page.getByLabel("Line 1 sign type").selectOption("Channel Letters");
  await page.locator('[data-artwork-id^="text-line:"] [data-visible-artwork-bounds]').click();
  const toolbar=page.getByRole("toolbar",{name:"Sign editing"});
  await toolbar.getByLabel("Mount",{exact:true}).selectOption("Backer Mount");
  await toolbar.getByRole("button",{name:"Backer dimensions"}).click();
  await toolbar.getByLabel("Backer color").fill("#345678");
  await toolbar.getByLabel("Backer height").fill("169");
  await page.getByRole("button",{name:"Generate mockup for line 1",exact:true}).click();
  await expect.poll(()=>fixture.commands.length).toBe(1);
  const spec=fixture.commands[0]!.spec;
  expect(spec.support).toEqual({mount:"Backer Mount",color:"#345678",width:110,height:169});
  expect(spec.backer).toMatchObject({enabled:true,color:{source:"CUSTOM",srgb:"#345678"}});
  expect(spec.composition?.textLines[0]?.support).toEqual(spec.support);
  expect(fixture.errors).toEqual([]);
  expect(fixture.blocked).toEqual([]);
});

test("sign toolbar stacks letters, adjusts line spacing and submits the vertical paths",async({page})=>{
  const fixture=await generationFixture(page,false,false);
  await page.getByRole("button",{name:"+ Add Text",exact:true}).click();
  await textInput(page).fill("MUSE");
  await page.getByLabel("Line 1 sign type").selectOption("Channel Letters");
  const layer=page.locator('[data-artwork-id^="text-line:"]');
  const bounds=layer.locator("[data-visible-artwork-bounds]");
  await bounds.click();
  const toolbar=page.getByRole("toolbar",{name:"Sign editing"});
  const action=(name:string)=>toolbar.getByRole("button",{name,exact:true});
  await toolbar.getByLabel("Text color",{exact:true}).fill("#1d3d4f");
  const ratio=async()=>{
    const rect=await bounds.boundingBox();
    return rect? rect.height/rect.width : 0;
  };
  await action("Configure").click();
  await action("Styling").click();
  await action("Stack letters").click();
  await expect.poll(ratio).toBeGreaterThan(2);
  await action("Unstack letters").click();
  await expect.poll(ratio).toBeLessThan(0.65);
  await action("Stack letters").click();
  const spacing=toolbar.getByLabel("Line spacing",{exact:true});
  await spacing.fill("1.35");
  await expect.poll(ratio).toBeGreaterThan(3);
  await expect(textInput(page)).toHaveValue("MUSE");
  const ink=await bounds.boundingBox();
  const remove=await layer.locator("[data-artwork-remove]").boundingBox();
  expect(remove!.x >= ink!.x+ink!.width || remove!.x+remove!.width <= ink!.x).toBe(true);
  expect((await spacing.boundingBox())!.y).toBeGreaterThan(ink!.y+ink!.height);
  await page.locator("[data-resize-scene]").first().screenshot({path:".scratch/mockup-editor/evaluation/cabinet-local/toolbar-stacked.png"});
  await page.getByRole("button",{name:"Generate mockup for line 1",exact:true}).click();
  await expect.poll(()=>fixture.commands.length).toBe(1);
  const composition=fixture.commands[0]!.spec.composition!;
  expect(composition.textLines[0]).toMatchObject({text:"MUSE",stackSpacing:1.35});
  expect(composition.heightPixels).toBeGreaterThan(composition.widthPixels*3);
  await reloadSavedCabinets(page,fixture.cardResultHash("20"));
  await expect(textInput(page)).toHaveValue("MUSE");
  await expect(layer).toHaveCount(0);
  expect(fixture.writes).toEqual(["upload","generate"]);
  expect(fixture.errors).toEqual([]);
  expect(fixture.blocked).toEqual([]);
});

test("cabinet generation: the saved night and day never have a stale 2D panel over the wall", async ({
  page,
}) => {
  const fixture = await generationFixture(page, false, false, true);
  await page.getByRole("button", { name: "+ Add Text", exact: true }).click();
  await textInput(page).fill("Muse Coffee");
  await page.getByLabel("Line 1 sign type").selectOption(cabinetType);
  const panel = cabinets(page);
  await panel.getByLabel("Face color", { exact: true }).fill("#6e4e4f");
  await panel.getByLabel("Trim color", { exact: true }).fill("#226ec2");
  await panel.getByLabel("Body color", { exact: true }).fill("#599aca");
  const front = page.locator(
    '[data-artwork-id^="text-line:"] [data-cabinet-view="front"]',
  );
  await expect(front).toBeVisible();
  await expect(front.locator('[data-part="body"]')).toHaveCount(0);
  await panel.getByLabel("Cabinet height").fill("19");
  await panel.getByLabel("Cabinet width").fill("75");
  const photo = page.getByRole("group", {
    name: "2D artwork on cleaned photo",
  });
  const original = (await front.boundingBox())!;
  const bounds = (await photo.boundingBox())!;
  const requestNight = page.getByRole("switch", {
    name: "Generate night view",
  });
  if ((await requestNight.getAttribute("aria-checked")) !== "true")
    await requestNight.click();
  await page
    .getByRole("button", { name: "Generate mockup for line 1", exact: true })
    .click();
  await expect.poll(() => fixture.commands.length).toBe(1);
  expect(fixture.commands[0]!.nightView).toBe(true);
  // The prepared 400 x 300 raster may round outwards by less than a pixel.
  const placement = fixture.commands[0]!.placement;
  const compareEdge = (actual: number, expected: number) =>
    expect(Math.abs(actual - expected)).toBeLessThan(1.1);
  for (const side of [-0.5, 0.5]) {
    compareEdge(
      (placement.centerX + side * placement.widthRatio) * 400,
      ((original.x - bounds.x + (0.5 + side) * original.width) / bounds.width) *
        400,
    );
    compareEdge(
      (placement.centerY + side * placement.heightRatio!) * 300,
      ((original.y - bounds.y + (0.5 + side) * original.height) /
        bounds.height) *
        300,
    );
  }
  const mode = page.getByRole("group", { name: "Mockup preview mode" });
  const after = page.getByAltText("After cleanup", { exact: true });
  for (const view of ["Night", "Day", "Night"]) {
    await mode.getByRole("button", { name: view, exact: true }).click();
    await expect(after).toHaveAttribute(
      "src",
      new RegExp(
        view === "Night" ? "e".repeat(64) : fixture.cardResultHash("20"),
      ),
    );
    await expect(front).toHaveCount(0);
  }
  await page.reload();
  await expect(textInput(page)).toHaveValue("Muse Coffee");
  await mode.getByRole("button", { name: "Night", exact: true }).click();
  await expect(after).toHaveAttribute("src", new RegExp("e".repeat(64)));
  await expect(front).toHaveCount(0);
  const width = panel.getByLabel("Cabinet width");
  const originalWidth = await width.inputValue();
  await width.fill("80");
  await expect(front).toBeVisible();
  await width.fill(originalWidth);
  await expect(front).toHaveCount(0);
  await textInput(page).fill("Muse Cafe");
  await expect(front).toBeVisible();
  expect(fixture.errors).toEqual([]);
  expect(fixture.blocked).toEqual([]);
});

for (const type of ["Vinyl (Beta)", "Vehicle Wrap (Beta)", "Window Graphics (Beta)", "Wall Mural (Beta)", "Banner (Beta)"]) {
  for (const text of [false, true]) {
    test(`flat sizing ${type} ${text ? "text" : "artwork"} keeps independent axes through generation`, async ({page}) => {
      const fixture = await generationFixture(page, false, !text);
      if (text) {
        await page.getByRole("button", {name:"+ Add Text",exact:true}).click();
        await textInput(page).fill("MUSE COFFEE");
        await page.getByLabel("Line 1 sign type").selectOption(type);
      } else {
        await page.locator('[data-artwork-id="13"] [data-visible-artwork-bounds]').click();
        await page.getByRole("toolbar",{name:"Sign editing"}).getByLabel("Sign type",{exact:true}).selectOption(type);
      }
      const layer = page.locator(text ? '[data-artwork-id^="text-line:"]' : '[data-artwork-id="13"]');
      const bounds = layer.locator("[data-visible-artwork-bounds]");
      await bounds.click();
      async function drag(handle: string, dx: number, dy: number) {
        const grip = layer.locator(`[data-resize-handle="${handle}"]`);
        await grip.scrollIntoViewIfNeeded();
        const box = (await grip.boundingBox())!;
        const x = box.x + box.width/2, y = box.y + box.height/2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x+dx, y+dy, {steps:4});
        await page.mouse.up();
      }
      const original = (await bounds.boundingBox())!;
      await drag("right", -33, 7);
      const narrow = (await bounds.boundingBox())!;
      expect(narrow.width).toBeLessThan(original.width - 26);
      expect(Math.abs(narrow.height-original.height)).toBeLessThan(1);
      expect(Math.abs(narrow.x-original.x)).toBeLessThan(1);
      await drag("bottom", 5, 25);
      const tall = (await bounds.boundingBox())!;
      expect(tall.height).toBeGreaterThan(narrow.height + 19);
      expect(Math.abs(tall.width-narrow.width)).toBeLessThan(1);
      expect(Math.abs(tall.y-narrow.y)).toBeLessThan(1);
      await drag("bottom-right", -20, 12);
      const final = (await bounds.boundingBox())!;
      expect(final.height).toBeGreaterThan(tall.height + 8);
      expect(final.width).toBeLessThan(tall.width - 16);
      const size = await layer.evaluate(node => ({
        widthRatio: parseFloat(node.style.width)/100,
        heightRatio: parseFloat(node.style.height)/100,
      }));
      expect(size.heightRatio).toBeGreaterThan(0);
      await page.reload();
      await expect(bounds).toBeVisible();
      await expect.poll(async()=>Math.abs((await bounds.boundingBox())!.height-final.height)).toBeLessThan(1);
      await page.getByRole("button",{name:text ? "Generate mockup for line 1" : "Generate mockup for artwork 1",exact:true}).click();
      await expect.poll(()=>fixture.commands.length).toBe(1);
      const command=fixture.commands[0]!;
      const placement=text ? command.spec.composition!.textLines[0]!.placement : command.placement;
      expect(placement.widthRatio).toBeCloseTo(size.widthRatio, 5);
      expect(placement.heightRatio).toBeCloseTo(size.heightRatio, 5);
      expect(command.spec.signType).toBe(type);
      expect(fixture.errors).toEqual([]);
      expect(fixture.blocked).toEqual([]);
    });
  }
}

test("flat sizing adjusts only the height of a generated banner after reload", async ({ page }) => {
  const fixture = await generationFixture(page);
  const layer = page.locator('[data-artwork-id="13"]');
  await layer.locator("[data-visible-artwork-bounds]").click();
  await page.getByRole("toolbar", {name:"Sign editing"}).getByLabel("Sign type",{exact:true}).selectOption("Banner (Beta)");
  async function resizeHeight() {
    const handle = layer.locator('[data-resize-handle="bottom"]');
    await handle.scrollIntoViewIfNeeded();
    const rect = (await handle.boundingBox())!;
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x,y + 23,{steps:4});
    await page.mouse.up();
  }
  await resizeHeight();
  await generate(page).click();
  await expect.poll(()=>fixture.commands.length).toBe(1);
  const initial = fixture.commands[0]!.placement;
  await reloadSavedCabinets(page,"d".repeat(64));
  await page.getByRole("button", {name:"Adjust 3D sign position and size"}).click();
  await expect(layer).toHaveAttribute("data-placement-kind", "generated-sign");
  await expect(layer.locator("[data-resize-handle]")).toHaveCount(8);
  expect(await layer.evaluate(node=>parseFloat(node.style.height)/100)).toBeCloseTo(initial.heightRatio!,5);
  await resizeHeight();
  await page.getByRole("button", {name:"Finish adjusting 3D sign"}).click();
  await expect.poll(()=>fixture.commands.length).toBe(2);
  const adjusted = fixture.commands[1]!.placement;
  expect(adjusted.widthRatio).toBeCloseTo(initial.widthRatio, 5);
  expect(adjusted.heightRatio).toBeGreaterThan(initial.heightRatio!);
  expect(fixture.errors).toEqual([]);
  expect(fixture.blocked).toEqual([]);
});

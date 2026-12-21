import { expect, test, type Page } from "playwright/test";

import { addCookieHeader, baseUrl } from "./helpers";

const fakeSession = "sb-cqgahycxekkmjgowwldo-auth-token.0=g4-local-ui-fixture";

test("G4-UI-00: a zero-Sign Survey creates a Sign in place and reveals photo upload", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeZeroSignProject(page);
  await page.goto(`${baseUrl}/projects/41`);
  await page.locator("#site-survey .button.primary").click();

  await expect(
    page.getByRole("heading", { name: "Add a Sign to begin Survey" }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Sign name" })
    .fill("Main storefront");
  await page.getByRole("button", { name: "Add Sign" }).click();

  await page
    .getByRole("button", { name: "Open Main storefront survey" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Survey & measurement" }),
  ).toBeVisible();
  await expect(page.getByText("Upload photo", { exact: true })).toBeVisible();
});

test("G4-UI-00B: a zero-Sign Mockup creates a Sign in place and reveals artwork upload", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeZeroSignProject(page);
  await page.goto(`${baseUrl}/projects/41?stage=details#mockups`);
  await page.getByRole("button", { name: "Select Mockups" }).click();

  await expect(
    page.getByRole("heading", { name: "Add a Sign to begin Mockups" }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Sign name" })
    .fill("Main storefront");
  await page.getByRole("button", { name: "Add Sign" }).click();

  await expect(
    page.getByRole("heading", { name: "Artwork & Mockup" }),
  ).toBeVisible();
  await expect(page.getByText("Upload artwork", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Composition" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Night View" })).toBeVisible();
  await page
    .locator('input[type="file"][accept="image/png,image/jpeg,image/svg+xml"]')
    .last()
    .setInputFiles({
      name: "customer-artwork.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><path d="M0 0h200v80H0z"/></svg>',
      ),
    });
  await expect(
    page.getByText(
      "Upload the customer's real Logo or artwork. No placeholder is used.",
    ),
  ).not.toBeVisible();
  await expect(
    page.locator('input[type="color"][aria-label="Face color"]'),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Channel Letters" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Channel Letters" }).click();
  await expect(
    page.getByRole("option", { name: "Cabinet/Lightbox Sign" }),
  ).toBeVisible();
  await page.getByRole("option", { name: "Cabinet/Lightbox Sign" }).click();
  await expect(
    page.getByRole("button", { name: "Cabinet/Lightbox Sign" }),
  ).toBeVisible();
  const nightViewSwitch = page.getByRole("switch", {
    name: "Generate night view",
  });
  await expect(nightViewSwitch).toHaveAttribute("aria-checked", "true");
  await nightViewSwitch.click();
  await expect(nightViewSwitch).toHaveAttribute("aria-checked", "false");
  await expect(
    page.getByRole("button", { name: "Complete Survey", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Generate Mockup" }),
  ).toBeEnabled();
  for (const label of [
    "Face fabrication",
    "Return fabrication",
    "LED fabrication",
  ]) {
    const toggle = page.getByRole("switch", { name: label });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
  }
  for (const label of ["Face color", "Return color", "LED color"]) {
    const colorPicker = page.locator(
      `input[type="color"][aria-label="${label}"]`,
    );
    await expect(colorPicker).toBeEnabled();
    await colorPicker.fill("#123456");
    await expect(colorPicker).toHaveValue("#123456");
  }
  const faceSource = page.getByRole("radiogroup", {
    name: "Face color source",
  });
  await faceSource.getByRole("radio", { name: "Custom color" }).check();
  await expect(
    faceSource.getByRole("radio", { name: "Custom color" }),
  ).toBeChecked();
  await faceSource.getByRole("radio", { name: "From artwork" }).check();
  await expect(
    faceSource.getByRole("radio", { name: "From artwork" }),
  ).toBeChecked();
});

test("G4-UI-01: Survey and Mockups share the real Project context without sample assets", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeProject(page);
  await page.goto(`${baseUrl}/projects/41`);
  await page.locator("#site-survey .button.primary").click();
  await expect(
    page.getByRole("heading", { name: "Edit Survey" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open Main storefront survey" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Survey & measurement" }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Upload the real storefront or building photo. No example image is shown.",
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Back to Survey", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Back to Project", exact: true })
    .click();
  await page.getByRole("button", { name: "Select Mockups" }).click();
  await expect(
    page.getByRole("heading", { name: "Artwork & Mockup" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "AI storefront cleanup" }),
  ).toBeVisible();
  await expect(page.getByText(/AI_CREDENTIAL_MISSING/)).not.toBeVisible();
  await expect(
    page.getByText("VISUAL_ONLY · no exact size or firm quote"),
  ).toBeVisible();
});

test("G4-UI-19: saved Cleanup is the canvas background and the Stitch CTA does not invoke the legacy generator", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  const legacyGenerateRequests: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      request.url().includes("/api/projects/41/mockup")
    )
      legacyGenerateRequests.push(request.url());
  });
  const savedWorkspace = mockupWorkspace([
    {
      id: "7",
      name: "Main storefront",
      photos: [apiAsset("19", "1".repeat(64))],
      measurements: [],
      artworks: [apiAsset("12", "2".repeat(64))],
      cleanups: [
        {
          id: "21",
          status: "SUCCEEDED",
          clean_plate_hash: "3".repeat(64),
          created_at: "2026-10-29T00:00:00.000Z",
        },
      ],
      concepts: [],
    },
  ]);
  await routeProject(page, savedWorkspace);
  await page.route("**/api/projects/41/assets/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#d8c4a5"/></svg>',
    });
  });
  await page.goto(`${baseUrl}/projects/41`);
  await page.getByRole("button", { name: "Select Mockups" }).click();
  await expect(
    page.getByRole("img", { name: "Cleaned storefront" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Generate Mockup" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Generate Mockup" }).click();
  expect(legacyGenerateRequests).toEqual([]);
  await expect(page.getByLabel("Face color")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Channel Letters" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Flush Mount" }).click();
  await page.getByRole("option", { name: "Raceway Mount" }).click();
  await expect(
    page.getByRole("button", { name: "Raceway Mount" }),
  ).toBeVisible();
});

for (const viewport of [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
]) {
  test(`G4-UI-02: Project Mockups has no horizontal overflow at ${viewport.width}x${viewport.height}`, async ({
    page,
  }, testInfo) => {
    const browserErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") browserErrors.push(message.text());
    });
    page.on("pageerror", (error) => browserErrors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400)
        browserErrors.push(`${response.status()} ${response.url()}`);
    });
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await addCookieHeader(page.context(), fakeSession);
    await routeProject(page);
    await page.goto(`${baseUrl}/projects/41`);
    await expect(
      page.getByRole("button", { name: "Select Mockups" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Select Mockups" }).click();
    await expect(
      page.getByRole("heading", { name: "Artwork & Mockup" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Composition" }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Night View" }),
    ).toBeVisible();
    const uploadFocus = await page
      .getByRole("region", { name: "Composition" })
      .locator('input[type="file"]')
      .evaluate((input) => {
        (input as HTMLInputElement).focus();
        return getComputedStyle(input.parentElement!).outlineStyle;
      });
    expect(uploadFocus).toBe("solid");
    const switchTransition = await page
      .getByRole("switch", { name: "Generate night view" })
      .evaluate((element) => getComputedStyle(element).transitionDuration);
    expect(Number.parseFloat(switchTransition)).toBeLessThan(0.001);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <=
          document.documentElement.clientWidth,
      ),
    ).toBe(true);
    expect(browserErrors).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(
        `mockups-${viewport.width}x${viewport.height}.png`,
      ),
      fullPage: true,
    });
  });
}

async function routeProject(page: Page, workspace = mockupWorkspace()) {
  await page.route("**/api/projects/41/survey-checklist", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        snapshot: {
          projectId: "41",
          organizationId: "7",
          templateKey: "signage.pm.default",
          templateVersion: 1,
          canEdit: true,
          items: [],
        },
        traceId: "fixture-survey-checklist",
      }),
    });
  });
  await page.route("**/api/projects/41", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ workspace: projectWorkspace() }),
    });
  });
  await page.route("**/api/projects/41/mockup", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace,
        capabilities: {
          imageCleanup: {
            available: false,
            code: "AI_CREDENTIAL_MISSING",
            primary: "FLUX Fill",
            fallback: "Gemini Image",
          },
        },
      }),
    });
  });
}

async function routeZeroSignProject(page: Page) {
  let signCreated = false;
  let artworkUploaded = false;
  await page.route("**/api/projects/41", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: projectWorkspace(
          signCreated
            ? [{ id: "7", name: "Main storefront", placements: [] }]
            : [],
        ),
      }),
    });
  });
  await page.route("**/api/projects/41/mockup", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        workspace: mockupWorkspace(
          signCreated
            ? [
                {
                  id: "7",
                  name: "Main storefront",
                  photos: [],
                  measurements: [],
                  artworks: artworkUploaded
                    ? [
                        {
                          id: "12",
                          content_hash: "a".repeat(64),
                          mime_type: "image/svg+xml",
                          width_pixels: null,
                          height_pixels: null,
                          created_at: "2026-09-24T00:00:00.000Z",
                        },
                      ]
                    : [],
                  cleanups: [],
                  concepts: [],
                },
              ]
            : [],
        ),
        capabilities: {
          imageCleanup: {
            available: false,
            code: "AI_CREDENTIAL_MISSING",
            primary: "FLUX Fill",
            fallback: "Gemini Image",
          },
        },
      }),
    });
  });
  await page.route("**/api/projects/41/signs", async (route) => {
    signCreated = true;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        result: {
          projectId: "41",
          signId: "7",
          resultingVersion: 2,
          replayed: false,
        },
        traceId: "trace-add-sign",
      }),
    });
  });
  await page.route("**/api/projects/project-assets", async (route) => {
    artworkUploaded = true;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        assetVersionId: "12",
        assetHash: "a".repeat(64),
        kind: "ARTWORK",
        widthPixels: null,
        heightPixels: null,
        replayed: false,
        traceId: "trace-upload-artwork",
      }),
    });
  });
}

function projectWorkspace(
  signs = [{ id: "7", name: "Main storefront", placements: [] }],
) {
  return {
    project: {
      id: "41",
      organization_id: "7",
      client_name: "Northstar Dental Group",
      name: "Riverside channel letters",
      notes: "",
      origin: "MANUAL",
      current_milestone: "details_complete",
      version: 1,
    },
    sites: [
      {
        id: "1",
        address_line_1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postal_code: "78741",
      },
    ],
    contacts: [],
    surveyors: [],
    maps: [{ id: "1", label: "Satellite map", map_type: "SATELLITE" }],
    signs,
    opportunityLinks: [],
    stageEvents: [],
  };
}

function mockupWorkspace(
  signs = [
    {
      id: "7",
      name: "Main storefront",
      photos: [],
      measurements: [],
      artworks: [],
      cleanups: [],
      concepts: [],
    },
  ],
) {
  return { projectId: "41", organizationId: "7", signs };
}

function apiAsset(id: string, hash: string) {
  return {
    id,
    content_hash: hash,
    mime_type: "image/svg+xml",
    width_pixels: 400,
    height_pixels: 300,
    created_at: "2026-10-29T00:00:00.000Z",
  };
}

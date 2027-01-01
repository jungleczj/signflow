import { expect, test, type Page } from "playwright/test";
import { installTextFixture, textInput } from "./fixtures/mockup-text";

const evidence = ".scratch/mockup-editor/evaluation/cabinet-local";
const cabinet = "Cabinet/Lightbox Sign";
const replacement = "Face replacement";
const signTypes = [
  "Channel Letters",
  "Channel Shape (Beta)",
  cabinet,
  "Dimensional Letters",
  "Vinyl (Beta)",
  "Monument Sign (Beta)",
  "Pylon Sign (Beta)",
  "Vehicle Wrap (Beta)",
  "Window Graphics (Beta)",
  "Wall Mural (Beta)",
  "Banner (Beta)",
  "Blade Sign (Beta)",
  replacement,
];

async function selectOnPhoto(page: Page, source: "artwork" | "text") {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.routeWebSocket(/^wss?:\/\/[^/]+\/realtime\//, (socket) =>
    socket.close(),
  );
  const errors: string[] = [];
  const posts: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    if (request.method() !== "GET" && request.url().includes("/api/"))
      posts.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  // Use visibly different foreground and background assets for the toolbar.
  // The generic fixture otherwise serves one identical solid image for both.
  const writes = await installTextFixture(
    page,
    source === "artwork",
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (!path.includes("/assets/")) return false;
      const logo = path.endsWith("c".repeat(64));
      const svg = logo
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
      <g fill="#1d3d4f" text-anchor="middle" font-family="Georgia,serif" font-weight="bold">
      <text x="200" y="150" font-size="66" letter-spacing="2">MUSE</text>
      <text x="204" y="181" font-size="21" letter-spacing="8">COFFEE</text></g></svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
      <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#839aa6"/><stop offset="1" stop-color="#293a42"/></linearGradient>
      <linearGradient id="stone" x2="0" y2="1"><stop stop-color="#a09483"/><stop offset=".22" stop-color="#cfbaa5"/><stop offset="1" stop-color="#e5dace"/></linearGradient></defs>
      <rect width="400" height="300" fill="url(#stone)"/><path d="M0 15H400M0 199H400" stroke="#4b4139" stroke-width="10"/>
      <rect x="0" y="205" width="400" height="95" fill="url(#sky)"/>
      <path d="M70 205L0 278V300H43L140 205M280 205L190 300H234L325 205" fill="#d3e7ee" opacity=".15"/>
      <path d="M5 203V300M94 203V300M198 203V300M302 203V300M395 203V300" stroke="#393633" stroke-width="7"/></svg>`;
      await route.fulfill({ contentType: "image/svg+xml", body: svg });
      return true;
    },
  );
  const composition = page.getByRole("region", {
    name: "Composition",
    exact: true,
  });
  const lineType = composition.getByLabel("Line 1 sign type", { exact: true });
  if (source === "text") {
    await composition
      .getByRole("button", { name: "+ Add Text", exact: true })
      .click();
    await textInput(page).fill("COFFEE");
    await lineType.selectOption("Channel Letters");
  }
  const night = page.getByRole("switch", { name: "Generate night view" });
  if ((await night.getAttribute("aria-checked")) === "true")
    await night.click();
  await expect(night).toHaveAttribute("aria-checked", "false");
  const layer = page.locator(
    source === "artwork"
      ? '[data-artwork-id="13"]'
      : '[data-artwork-id^="text-line:"]',
  );
  await layer.locator("[data-visible-artwork-bounds]").click();
  await expect(layer).toHaveAttribute("data-selected", "true");
  const toolbar = page.getByRole("toolbar", { name: "Sign editing" });
  await expect(toolbar).toBeVisible();
  const field = (name: string) => toolbar.getByLabel(name, { exact: true });
  const type = field("Sign type");
  await expect(type).toHaveValue("Channel Letters");
  return {
    toolbar,
    type,
    field,
    layer,
    composition,
    lineType,
    night,
    panel: composition.getByRole("region", { name: "Cabinet preview" }),
    activity: { errors, writes, posts },
  };
}

for (const source of ["artwork", "text"] as const) {
  test(`sign toolbar keeps every ${source} sign type in sync with Composition`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const {
      toolbar,
      type,
      field,
      composition,
      lineType,
      night,
      panel,
      activity,
    } = await selectOnPhoto(page, source);
    const values = await type
      .locator("option")
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      );
    expect(values.sort()).toEqual([...signTypes].sort());
    const preview = toolbar
      .getByRole("button", { name: "Selected layer" })
      .locator("img");
    await expect(preview).toHaveAttribute(
      "src",
      source === "text" ? /^data:image\/png/ : /variant=thumbnail/,
    );
    await expect
      .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);

    for (const value of signTypes) {
      await test.step(value, async () => {
        await type.selectOption(value);
        await expect(type).toHaveValue(value);
        const selected = value === replacement ? cabinet : value;
        if (source === "text") await expect(lineType).toHaveValue(selected);
        else
          await expect(
            composition.getByRole("button", { name: selected, exact: true }),
          ).toBeVisible();

        if (value === "Channel Letters") {
          await expect(field("Lighting")).toBeVisible();
          await expect(field("Mount")).toBeVisible();
          await expect(
            toolbar.getByRole("button", { name: "Configure", exact: true }),
          ).toBeVisible();
        } else if (value === "Window Graphics (Beta)") {
          await expect(
            toolbar.getByRole("button", { name: "Film", exact: true }),
          ).toBeVisible();
          await expect(field("Lighting")).toBeHidden();
        } else if (value === cabinet || value === replacement) {
          await expect(panel.getByLabel("Cabinet scope")).toHaveValue(
            value === replacement ? "face" : "new",
          );
          await expect(field("Lighting")).toBeVisible();
          if (value === replacement) {
            await expect(field("Mount")).toBeHidden();
            await expect(
              panel.getByLabel("Mount", { exact: true }),
            ).toBeHidden();
            await expect(night).toHaveAttribute("aria-checked", "true");
          }
        }
      });
    }
    await page
      .locator("[data-resize-scene]")
      .first()
      .screenshot({ path: `${evidence}/scene-${source}-replacement.png` });
    await toolbar.screenshot({
      path: `${evidence}/toolbar-${source}-replacement.png`,
    });
    await type.selectOption("Channel Letters");
    await expect(panel).toHaveCount(0);
    await expect(field("Mount")).toBeVisible();
    expect(activity).toEqual({ errors: [], writes: [], posts: [] });
  });
}

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const) {
  test(`sign toolbar changes cabinet lighting and mounting at ${width}×${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const { toolbar, type, field, panel, layer, activity } =
      await selectOnPhoto(page, "artwork");
    await type.focus();
    await expect(type).toBeFocused();
    await type.selectOption(cabinet);
    const front = layer.locator('[data-cabinet-view="front"]');
    for (const light of ["off", "internal"]) {
      await field("Lighting").selectOption(light);
      await expect(panel.getByLabel("Lighting", { exact: true })).toHaveValue(
        light,
      );
    }
    for (const mount of ["raceway", "flush", "backer"]) {
      await field("Mount").selectOption(mount);
      await expect(panel.getByLabel("Mount", { exact: true })).toHaveValue(
        mount,
      );
      await expect(front.locator("[data-support]")).toHaveCount(
        mount === "flush" ? 0 : 1,
      );
      if (mount !== "flush")
        await expect(front.locator(`[data-support="${mount}"]`)).toBeVisible();
    }
    await toolbar.scrollIntoViewIfNeeded();
    const bounds = await toolbar.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(-1);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBe(0);
    await page.screenshot({
      path: `${evidence}/toolbar-${width}x${height}.png`,
    });
    await toolbar.getByRole("button", { name: "More actions" }).click();
    await toolbar.getByRole("button", { name: "Ungroup", exact: true }).click();
    await expect(
      toolbar.getByRole("button", { name: "Scale 100%" }),
    ).toBeVisible();
    await toolbar.getByRole("button", { name: "Selected layer" }).click();
    await toolbar.getByRole("button", { name: "Group", exact: true }).click();
    await expect(field("Lighting")).toBeVisible();
    await toolbar.getByRole("button", { name: "Configure" }).click();
    await expect(field("Backer color")).toBeVisible();
    await toolbar.getByRole("button", { name: "Open Composition" }).click();
    await expect(panel.getByLabel("Cabinet width")).toBeFocused();
    expect(activity).toEqual({ errors: [], writes: [], posts: [] });
  });
}

for (const source of ["artwork", "text"] as const) {
  test(`sign toolbar edits the ${source} film independently, locks size and clears incompatible options`, async ({
    page,
  }) => {
    const { toolbar, field, type, layer, activity } = await selectOnPhoto(
      page,
      source,
    );
    const action = (name: string) =>
      toolbar.getByRole("button", { name, exact: true });
    await type.selectOption("Window Graphics (Beta)");
    await action("Film").click();
    for (const material of ["opaque", "perforated", "frosted"]) {
      await field("Film material").selectOption(material);
      await expect(layer.locator("[data-film]")).toHaveAttribute(
        "data-film",
        material,
      );
    }
    await field("Film width").fill("155");
    await field("Film height").fill("120");
    const ink = await layer
      .locator("[data-visible-artwork-bounds]")
      .boundingBox();
    const film = await layer.locator("[data-film]").boundingBox();
    expect(film!.width / ink!.width).toBeCloseTo(1.55, 2);
    expect(film!.height / ink!.height).toBeCloseTo(1.2, 2);
    const filmField = await field("Film height").boundingBox();
    expect(filmField!.y).toBeGreaterThan(film!.y + film!.height);
    if (source === "artwork")
      await page
        .locator("[data-resize-scene]")
        .first()
        .screenshot({ path: evidence + "/toolbar-film.png" });
    await expect(layer.locator("[data-film]")).toHaveCSS("width", /\d+.*px/);
    await expect(layer.locator("[data-film]")).toHaveAttribute(
      "style",
      /width: 155%/,
    );
    await action("More actions").click();
    await action("Lock size").click();
    await expect(layer.locator("[data-resize-handle]")).toHaveCount(0);
    await action("More actions").click();
    await action("Unlock size").click();
    await expect(layer.locator("[data-resize-handle]")).toHaveCount(8);
    await type.selectOption("Channel Letters");
    await expect(layer.locator("[data-film]")).toHaveCount(0);
    await expect(action("Film")).toHaveCount(0);
    if (source === "text") {
      await action("Configure").click();
      await action("Styling").click();
      await field("Font weight").selectOption("700");
      await field("Typeface").selectOption("Anton");
      await expect(field("Font weight")).toHaveValue("400");
      await expect(
        field("Font weight").locator('[value="700"]'),
      ).toBeDisabled();
      await field("Typeface").selectOption("Georgia");
      await expect(field("Typeface")).toHaveValue("Georgia");
    }
    expect(activity).toEqual({ errors: [], writes: [], posts: [] });
  });
}

for (const source of ["artwork", "text"] as const) {
  test(`sign toolbar isolates channel ${source} mounts, dimensions and direct mounting`, async ({
    page,
  }) => {
    const { toolbar, field, layer, activity } = await selectOnPhoto(
      page,
      source,
    );
    const shape = layer.locator("[data-channel-support]");
    for (const name of ["Raceway", "Backer"]) {
      await field("Mount").selectOption(name + " Mount");
      await expect(shape).toHaveAttribute(
        "data-channel-support",
        name + " Mount",
      );
      await toolbar.getByRole("button", { name: name + " dimensions" }).click();
      await field(name + " width").fill("122");
      await field(name + " height").fill(name === "Raceway" ? "35" : "142");
      await field(name + " color").fill("#8899aa");
      await expect(shape).toHaveAttribute("style", /width: 122%/);
      await expect(shape).toHaveAttribute(
        "style",
        name === "Raceway" ? /height: 35%/ : /height: 142%/,
      );
      await expect(shape).toHaveCSS("background-color", "rgb(136, 153, 170)");
      await page
        .locator("[data-resize-scene]")
        .first()
        .screenshot({
          path: evidence + "/toolbar-" + source + "-" + name + ".png",
        });
    }
    await field("Mount").selectOption("Flush Mount");
    await expect(shape).toHaveCount(0);
    await expect(
      toolbar.getByRole("button", { name: /dimensions/ }),
    ).toHaveCount(0);
    expect(activity).toEqual({ errors: [], writes: [], posts: [] });
  });
}

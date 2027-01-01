import { expect, test, type Page } from "playwright/test";
import { installTextFixture, textInput } from "./fixtures/mockup-text";

const type = "Cabinet/Lightbox Sign";
const preview = (page: Page) =>
  page.getByRole("region", { name: "Cabinet preview" });
const evidence = ".scratch/mockup-editor/evaluation/cabinet-local";

async function openEditor(page: Page, withArtwork: boolean) {
  // Same isolated HTTP fixture as the text tests, with no Realtime backend.
  await page.routeWebSocket(/^wss?:\/\/[^/]+\/realtime\//, (socket) =>
    socket.close(),
  );
  const errors: string[] = [];
  const posts: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    if (request.method() !== "GET" && request.url().includes("/api/"))
      posts.push(request.method() + " " + new URL(request.url()).pathname);
  });
  const writes = await installTextFixture(page, withArtwork);
  return { errors, writes, posts };
}

async function openCabinet(page: Page) {
  const activity = await openEditor(page, true);
  await page
    .getByRole("button", { name: "Channel Letters", exact: true })
    .click();
  await page.getByRole("option", { name: type, exact: true }).click();
  const panel = preview(page);
  await expect(panel.getByTestId("cabinet-opening")).toHaveText("70 × 22 in");
  return { ...activity, panel };
}

async function checkCompositionOrder(page: Page, withArtwork: boolean) {
  const composition = page.getByRole("region", {
    name: "Composition",
    exact: true,
  });
  const lines = composition.getByRole("region", {
    name: "Text Lines",
    exact: true,
  });
  const heading = composition
    .locator("div")
    .filter({ hasText: /^Artwork$/ })
    .first();
  const actions = [
    composition.getByText("Upload Artwork", { exact: true }),
    ...(withArtwork
      ? ["+ Add another artwork", "Import from Library"]
      : ["From Library", "+ Add Text"]
    ).map((name) => composition.getByRole("button", { name, exact: true })),
  ];
  await expect(lines).toBeVisible();
  await expect(heading).toBeVisible();
  await lines.scrollIntoViewIfNeeded();
  const textBounds = await lines.boundingBox();
  if (!textBounds) throw new Error("Missing Text Lines in Composition");
  if (withArtwork) {
    const artwork = composition.getByRole("article").filter({
      has: page.getByRole("button", {
        name: "Generate mockup for artwork 1",
        exact: true,
      }),
    });
    await expect(artwork).toBeVisible();
    expect(
      await artwork.evaluate((el) => el.getBoundingClientRect().bottom),
    ).toBeLessThanOrEqual(textBounds.y + 1);
  } else {
    actions.push(
      heading,
      composition.getByText("Add artwork or text to start building your sign"),
      composition.getByText("Enter text or upload logo"),
    );
  }
  for (const action of actions) {
    await expect(action).toBeVisible();
    const top = await action.evaluate(
      (el) => el.getBoundingClientRect().top + window.scrollY,
    );
    expect(
      top,
      `${await action.textContent()} must follow Text Lines`,
    ).toBeGreaterThanOrEqual(
      await lines.evaluate(
        (el) => el.getBoundingClientRect().bottom + window.scrollY - 1,
      ),
    );
  }
  return composition;
}

const viewports = [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
] as const;

test("cabinet editor: empty Artwork controls follow Text Lines on all five viewports", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const activity = await openEditor(page, false);
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    const composition = await checkCompositionOrder(page, false);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBe(0);
    await composition.screenshot({
      path: `${evidence}/composition-empty-${width}x${height}.png`,
    });
  }
  await page.getByRole("button", { name: "+ Add Text", exact: true }).click();
  await expect(textInput(page)).toBeFocused();
  await checkCompositionOrder(page, false);
  expect(activity).toEqual({ errors: [], writes: [], posts: [] });
});

for (const [width, height] of viewports) {
  test(`cabinet preview at ${width}×${height}`, async ({ page }) => {
    test.setTimeout(65000);
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { errors, writes, posts, panel } = await openCabinet(page);
    const night = panel.getByRole("button", { name: "Night", exact: true });
    await panel.getByRole("button", { name: "Day", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(night).toBeFocused();
    expect(
      await night.evaluate((b) => getComputedStyle(b).outlineStyle),
    ).not.toBe("none");
    await page.keyboard.press("Space");
    await expect(panel.locator('[data-cabinet-view="front"]')).toHaveAttribute(
      "data-lit",
      "true",
    );
    await expect(
      panel.locator('[data-part="light-path"]').first(),
    ).toBeVisible();
    const overlay = page
      .locator('[data-artwork-id="13"] [data-cabinet-view="front"]')
      .first();
    await expect(overlay).toHaveAttribute("data-lit", "true");
    await expect(overlay.locator('[data-part="body"]')).toHaveCount(0);
    await panel.getByLabel("Mount", { exact: true }).selectOption("raceway");
    await panel.getByLabel("Rail length").fill("60");
    await panel.getByLabel("Rail depth").fill("3");
    await expect(panel.getByText("5 ft", { exact: true })).toBeVisible();
    await expect(panel.getByText("9 in", { exact: true })).toBeVisible();
    await expect(overlay.locator('[data-support="raceway"]')).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBe(0);
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
      0,
    );
    const composition = await checkCompositionOrder(page, true);
    await panel.screenshot({ path: `${evidence}/${width}x${height}.png` });
    await composition.screenshot({
      path: `${evidence}/composition-artwork-${width}x${height}.png`,
    });
    expect({ errors, writes, posts }).toEqual({
      errors: [],
      writes: [],
      posts: [],
    });
  });
}

test("cabinet on the survey photo resizes one axis at a time and restores both dimensions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { errors, writes, posts, panel } = await openCabinet(page);
  const cabinet = page.locator('[data-artwork-id="13"]');
  const width = panel.getByLabel("Cabinet width", { exact: true });
  const height = panel.getByLabel("Cabinet height", { exact: true });
  const size = () =>
    cabinet.evaluate((el) => {
      const { width, height } = el.getBoundingClientRect();
      return { width, height };
    });
  await cabinet.locator("[data-visible-artwork-bounds]").click();
  await expect(cabinet).toHaveAttribute("data-selected", "true");
  const loupe = page.locator("[data-resize-loupe]");
  await expect(loupe).toBeHidden();
  const drag = async (edge: "right" | "bottom") => {
    const handle = cabinet.locator(`[data-resize-handle="${edge}"]`);
    await expect(handle).toBeVisible();
    await handle.scrollIntoViewIfNeeded();
    const box = await handle.boundingBox();
    if (!box) throw new Error(`Missing cabinet resize handle: ${edge}`);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(
      x + (edge === "right" ? 30 : 0),
      y + (edge === "bottom" ? 24 : 0),
      { steps: 5 },
    );
    await expect(loupe).toBeVisible();
    await page.screenshot({
      path: `${evidence}/canvas-loupe-${edge}.png`,
    });
    await page.mouse.up();
    await expect(loupe).toBeHidden();
  };
  const original = await size();
  await page.screenshot({ path: `${evidence}/canvas-before-resize.png` });
  await drag("right");
  await expect
    .poll(async () => Number(await width.inputValue()))
    .toBeGreaterThan(72);
  await expect(height).toHaveValue("24");
  const newWidth = await width.inputValue();
  const wider = await size();
  expect(wider.width).toBeGreaterThan(original.width + 10);
  expect(Math.abs(wider.height - original.height)).toBeLessThan(2);
  await page.screenshot({ path: `${evidence}/canvas-width-resized.png` });
  await drag("bottom");
  await expect
    .poll(async () => Number(await height.inputValue()))
    .toBeGreaterThan(24);
  await expect(width).toHaveValue(newWidth);
  const newHeight = await height.inputValue();
  const taller = await size();
  expect(taller.height).toBeGreaterThan(wider.height + 10);
  expect(Math.abs(taller.width - wider.width)).toBeLessThan(2);
  await expect(panel.getByLabel("Artwork scale")).toHaveValue("100");
  await page.screenshot({ path: `${evidence}/canvas-height-resized.png` });
  await page.reload();
  await expect(width).toHaveValue(newWidth);
  await expect(height).toHaveValue(newHeight);
  await expect
    .poll(async () => Math.abs((await size()).width - taller.width))
    .toBeLessThan(2);
  await expect
    .poll(async () => Math.abs((await size()).height - taller.height))
    .toBeLessThan(2);
  expect({ errors, writes, posts }).toEqual({
    errors: [],
    writes: [],
    posts: [],
  });
});

test("cabinet text can move independently on the photo and keeps its offset when regrouped", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const activity = await openEditor(page, false);
  await page.getByRole("button", { name: "+ Add Text", exact: true }).click();
  await textInput(page).fill("COFFEE");
  await page.getByLabel("Line 1 sign type", { exact: true }).selectOption(type);
  const panel = preview(page);
  const button = (name: string) =>
    panel.getByRole("button", { name, exact: true });
  const cabinet = page.locator('[data-artwork-id^="text-line:"]');
  const front = cabinet.locator('[data-cabinet-view="front"]');
  await expect(front.locator("image")).toHaveAttribute(
    "href",
    /^data:image\/png/,
  );
  await expect(button("Ungroup")).toBeVisible();
  await expect(button("Group")).toHaveCount(0);

  // Measure the rendered face against the photo and the lettering against the
  // face, independently of the scroll needed to reach the panel buttons.
  const geometry = () =>
    front.evaluate((svg) => {
      const frame = svg.closest("[data-photo-frame]")!.getBoundingClientRect();
      const trim = svg
        .querySelector('[data-part="trim"]')!
        .getBoundingClientRect();
      const ink = svg.querySelector("image")!.getBoundingClientRect();
      return {
        x: trim.left - frame.left,
        y: trim.top - frame.top,
        width: trim.width,
        height: trim.height,
        textX: ink.left - trim.left,
        textY: ink.top - trim.top,
      };
    });
  const drag = async (dx: number, dy: number) => {
    await cabinet.scrollIntoViewIfNeeded();
    const box = await front.boundingBox();
    if (!box) throw new Error("Missing cabinet face on the survey photo");
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 5 });
    await page.mouse.up();
  };

  await cabinet.locator("[data-visible-artwork-bounds]").click();
  await expect(cabinet).toHaveAttribute("data-selected", "true");
  await page.screenshot({ path: `${evidence}/canvas-text-grouped.png` });
  const original = await geometry();
  await button("Ungroup").click();
  await expect(button("Cabinet")).toBeVisible();
  await button("Text").click();
  await drag(28, 10);
  await expect
    .poll(async () => (await geometry()).textX)
    .toBeGreaterThan(original.textX + 10);
  const separate = await geometry();
  expect(separate.textY).toBeGreaterThan(original.textY + 3);
  for (const key of ["x", "y", "width", "height"] as const) {
    expect(Math.abs(separate[key] - original[key])).toBeLessThan(1);
  }
  await page.screenshot({ path: `${evidence}/canvas-text-ungrouped.png` });
  await button("Group").click();
  await expect(button("Ungroup")).toBeVisible();
  await drag(-32, 16);
  await expect
    .poll(async () => (await geometry()).x)
    .toBeLessThan(separate.x - 10);
  const grouped = await geometry();
  expect(grouped.y).toBeGreaterThan(separate.y + 5);
  for (const key of ["textX", "textY", "width", "height"] as const) {
    expect(Math.abs(grouped[key] - separate[key])).toBeLessThan(1);
  }
  await page.screenshot({ path: `${evidence}/canvas-text-regrouped.png` });
  expect(activity).toEqual({ errors: [], writes: [], posts: [] });
});

test("cabinet body, support, text and artwork survive independent edits without submitting", async ({
  page,
}) => {
  const { errors, writes, posts, panel } = await openCabinet(page);
  const field = (name: string) =>
    panel.first().getByLabel(name, { exact: true });
  await field("Cabinet width").fill("96");
  await panel.getByRole("button", { name: "Ungroup", exact: true }).click();
  await panel.getByRole("button", { name: "Artwork", exact: true }).click();
  await field("Artwork scale").fill("75");
  const front = panel.locator('[data-cabinet-view="front"]');
  await front.scrollIntoViewIfNeeded();
  const frame = await front.boundingBox();
  if (!frame) throw new Error("Cabinet preview must have a draggable face.");
  const centerX = frame.x + frame.width / 2,
    centerY = frame.y + frame.height / 2;
  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX + 32, centerY);
  await page.mouse.up();
  await expect(front.locator('[data-part="opening-guide"]')).toBeVisible();
  await expect(field("Artwork X")).not.toHaveValue("0");
  await expect(field("Cabinet width")).toHaveValue("96");
  await field("Artwork X").fill("15");
  await expect(panel.getByTestId("cabinet-opening")).toHaveText("94 × 22 in");
  await panel.getByRole("button", { name: "Night" }).click();
  await field("Lighting").selectOption("off");
  await expect(panel.locator('[data-part="light-path"]')).toHaveCount(0);
  await field("Mount").selectOption("backer");
  await field("Backer width").fill("108");
  await field("Backer thickness").fill("2");
  await field("X offset").fill("4");
  await expect(field("Backer height")).toHaveValue("36");
  await expect(panel.getByText("27.00 ft²")).toBeVisible();
  await expect(field("Rail length")).toHaveCount(0);
  await field("Retainer").fill("12");
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(panel.locator("svg")).toHaveCount(0);
  await page.reload();
  await expect(field("Retainer")).toHaveValue("1");
  await expect(field("Backer width")).toHaveValue("108");
  await expect(field("Artwork scale")).toHaveValue("75");
  await field("Mount").selectOption("flush");
  await expect(field("Backer width")).toHaveCount(0);
  await expect(panel.locator("[data-support]")).toHaveCount(0);
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await textInput(page).fill("COFFEE");
  await page.getByLabel("Line 1 sign type").selectOption(type);
  await expect(panel).toHaveCount(2);
  await expect(panel.last().getByTestId("cabinet-opening")).toHaveText(
    "70 × 22 in",
  );
  await expect(panel.last().locator("svg image")).toHaveAttribute(
    "href",
    /^data:image\/png/,
  );
  await checkCompositionOrder(page, true);
  await page.getByRole("button", { name: type, exact: true }).click();
  await page
    .getByRole("listbox", { name: "Sign type" })
    .getByRole("option", { name: "Channel Letters", exact: true })
    .click();
  await expect(panel).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Halo", exact: true }),
  ).toBeVisible();
  expect({ errors, writes, posts }).toEqual({
    errors: [],
    writes: [],
    posts: [],
  });
});

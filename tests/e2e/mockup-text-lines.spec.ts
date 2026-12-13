import { mkdir, writeFile } from "node:fs/promises";
import { expect, test } from "playwright/test";
import { installTextFixture, textInput } from "./fixtures/mockup-text";

const evidence =
  ".scratch/mockup-editor/evaluation/text-lines-style-2026-11-13";

test("text lines: Add Text, independent controls, real PNG preview, ordering, isolation and reload", async ({
  page,
}) => {
  const writes = await installTextFixture(page);
  await page.getByRole("button", { name: "+ Add Text", exact: true }).click();
  await expect(textInput(page)).toBeFocused();
  await textInput(page).fill("Oak & Pine");
  await page
    .getByRole("combobox", { name: "Line 1 sign type", exact: true })
    .selectOption("Channel Letters");
  await page
    .getByRole("combobox", { name: "Line 1 font", exact: true })
    .selectOption("Georgia");
  await page
    .getByRole("button", { name: "Line 1 font weight 700", exact: true })
    .click();
  await page
    .getByRole("slider", { name: "Line 1 outline", exact: true })
    .fill("2");
  await page
    .getByRole("slider", { name: "Line 1 spacing", exact: true })
    .fill("0.1");
  await page.getByLabel("Line 1 Face color", { exact: true }).fill("#123456");
  const preview = page.locator('[data-artwork-id^="text-line:"] img').first();
  await expect(preview).toBeVisible();
  await expect
    .poll(() =>
      preview.evaluate(
        (img: HTMLImageElement) =>
          img.complete &&
          img.naturalWidth > 0 &&
          img.src.startsWith("data:image/png"),
      ),
    )
    .toBe(true);
  await textInput(page).fill("AVATAR ffi سلام");
  const expectedWidth = await page.evaluate(() => {
    const context = document.createElement("canvas").getContext("2d")!;
    context.font = '700 100px "Georgia"';
    context.letterSpacing = "10px";
    const metrics = context.measureText("AVATAR ffi سلام");
    return Math.ceil(
      Math.max(0, metrics.width, metrics.actualBoundingBoxRight) +
        Math.max(0, metrics.actualBoundingBoxLeft) +
        10,
    );
  });
  await expect
    .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(expectedWidth);
  // The existing zoom trigger only receives pointer events while its photo is hovered.
  await page.locator("[data-photo-frame]").hover();
  await expect(
    page.getByRole("button", { name: "Open enlarged photo", exact: true }),
  ).toHaveCSS("pointer-events", "auto");
  await page
    .getByRole("button", { name: "Open enlarged photo", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").locator('img[src^="data:image/png"]'),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Close enlarged photo", exact: true })
    .click();
  await textInput(page).fill("Oak & Pine");
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await expect(textInput(page, 2)).toBeFocused();
  await textInput(page, 2).fill("COFFEE");
  await page
    .getByRole("button", { name: "Reorder line 2", exact: true })
    .focus();
  await page.keyboard.press("ArrowUp");
  await expect(textInput(page)).toHaveValue("COFFEE");
  await expect(textInput(page, 2)).toHaveValue("Oak & Pine");
  await page.reload();
  await expect(textInput(page, 2)).toHaveValue("Oak & Pine");
  await expect(
    page.getByRole("combobox", { name: "Line 2 font", exact: true }),
  ).toHaveValue("Georgia");
  await expect(
    page.getByRole("button", { name: "Line 2 font weight 700", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("slider", { name: "Line 2 spacing", exact: true }),
  ).toHaveValue("0.1");
  await page
    .getByRole("button", { name: "View Main storefront, photo 2", exact: true })
    .click();
  await expect(textInput(page)).toHaveCount(0);
  await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
  await textInput(page).fill("OTHER PHOTO");
  await page
    .getByRole("button", { name: "View Main storefront, photo 1", exact: true })
    .click();
  await expect(textInput(page)).toHaveValue("COFFEE");
  await page
    .getByRole("button", { name: "Delete line 1", exact: true })
    .click();
  await expect(textInput(page)).toHaveValue("Oak & Pine");
  await expect(textInput(page)).toBeFocused();
  // Every bundled font/weight now generates, so use an unsupported glyph to
  // verify an invalid draft fails preparation locally without any write.
  await textInput(page).fill("Oak & Pine سلام");
  await page
    .getByRole("button", { name: "Generate Mockup", exact: true })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({
        hasText: "This text contains characters or a layout",
      }),
  ).toContainText("This text contains characters or a layout");
  const remainingTextId = await page
    .locator("[data-line-id]")
    .getAttribute("data-line-id");
  const canvasText = page.locator(
    `[data-artwork-id="text-line:${remainingTextId}"]`,
  );
  // Wait for the async PNG for the remaining row, rather than selecting its removed predecessor.
  await expect(canvasText).toBeVisible();
  await canvasText.focus();
  await page.keyboard.press("Enter");
  await canvasText
    .getByRole("button", { name: "Remove 2D artwork 1", exact: true })
    .click();
  await expect(textInput(page)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "+ Add Line", exact: true }),
  ).toBeFocused();
  expect(writes).toEqual([]);
});

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
]) {
  test(`text lines: viewport ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const writes = await installTextFixture(page, true);
    const navigation = page.locator(width >= 768 ? ".sidebar" : ".mobile-nav");
    const navigationBefore = await navigation.evaluate(
      (element) => element.getBoundingClientRect().top,
    );
    await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
    // Fabrication must be selectable before choosing a sign type.
    for (const [label, value] of [
      ["lighting", "Halo"],
      ["mount", "Flush Mount"],
      ["material", "Acrylic"],
    ]) {
      const choice = page.getByRole("combobox", {
        name: `Line 1 ${label}`,
        exact: true,
      });
      await expect(choice).toBeVisible();
      await expect(choice).toHaveValue(value);
    }
    await page
      .getByRole("combobox", { name: "Line 1 lighting", exact: true })
      .selectOption("Front-lit");
    await page
      .getByRole("combobox", { name: "Line 1 lighting", exact: true })
      .selectOption("Halo");
    await textInput(page).fill("Oak & Pine");
    await page
      .getByRole("combobox", { name: "Line 1 sign type", exact: true })
      .selectOption("Channel Letters");
    await textInput(page).focus();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("combobox", { name: "Line 1 font", exact: true }),
    ).toBeFocused();
    const textCard = page.locator("[data-line-id]").first();
    const artworkCard = page.locator('[class*="artworkCard"]').first();
    const cardStyle = await textCard.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        border: style.borderColor,
        radius: style.borderRadius,
      };
    });
    expect(cardStyle).toEqual(
      await artworkCard.evaluate((element) => {
        const style = getComputedStyle(element);
        return {
          background: style.backgroundColor,
          border: style.borderColor,
          radius: style.borderRadius,
        };
      }),
    );
    const inputBox = await textInput(page).boundingBox();
    const cardBox = await textCard.boundingBox();
    const controlHeights: number[] = [];
    const fabricationPositions: Array<{ x: number; y: number }> = [];
    for (const control of ["font", "lighting", "mount", "material"]) {
      const box = await page
        .getByRole("combobox", { name: `Line 1 ${control}`, exact: true })
        .boundingBox();
      expect(box!.height).toBe(inputBox!.height);
      controlHeights.push(box!.height);
      if (control !== "font")
        fabricationPositions.push({ x: box!.x, y: box!.y });
    }
    expect(inputBox!.height).toBe(32);
    expect(
      Math.abs(inputBox!.width - (cardBox!.width - (width < 768 ? 22 : 30))),
    ).toBeLessThanOrEqual(1);
    expect(
      new Set(fabricationPositions.map((position) => position.x)).size,
    ).toBe(1);
    expect(fabricationPositions[1]!.y).toBeGreaterThan(
      fabricationPositions[0]!.y,
    );
    expect(fabricationPositions[2]!.y).toBeGreaterThan(
      fabricationPositions[1]!.y,
    );
    const focus = await page
      .locator(":focus")
      .evaluate((element) => getComputedStyle(element).outlineStyle);
    expect(focus).not.toBe("none");
    await expect(
      page.locator('[data-artwork-id^="text-line:"] img').first(),
    ).toBeVisible();
    await page
      .getByRole("region", { name: "Text Lines", exact: true })
      .scrollIntoViewIfNeeded();
    const navigationAfter = await navigation.evaluate(
      (element) => element.getBoundingClientRect().top,
    );
    const navigationOffset = Math.abs(navigationAfter - navigationBefore);
    expect(navigationOffset).toBeLessThanOrEqual(1);
    const overflow = await page.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );
    expect(overflow).toBe(0);
    await mkdir(evidence, { recursive: true });
    await page.screenshot({
      path: `${evidence}/${width}x${height}.png`,
      fullPage: true,
    });
    await page
      .getByRole("region", { name: "Text Lines", exact: true })
      .screenshot({ path: `${evidence}/controls-${width}x${height}.png` });
    await writeFile(
      `${evidence}/${width}x${height}.json`,
      JSON.stringify(
        {
          width,
          height,
          overflow,
          errors,
          writes,
          focus,
          reducedMotion: true,
          navigationOffset,
          cardStyle,
          inputHeight: inputBox!.height,
          controlHeights,
          fabricationPositions,
        },
        null,
        2,
      ),
    );
    expect(errors).toEqual([]);
    expect(writes).toEqual([]);
  });
}

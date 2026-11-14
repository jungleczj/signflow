import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect, test, type Locator } from "playwright/test";
import { installTextFixture, textInput } from "./fixtures/mockup-text";

const evidence = resolve(
  ".scratch/mockup-editor/evaluation/task56-generate-alignment-2026-11-14",
);

async function geometry(button: Locator) {
  return button.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const card = element.closest("article")!.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      left: rect.left,
      right: rect.right,
      width: rect.width,
      height: rect.height,
      cardLeft: card.left,
      cardRight: card.right,
      cardWidth: card.width,
      font: style.font,
      color: style.color,
      background: style.backgroundColor,
      border: style.border,
      borderRadius: style.borderRadius,
      padding: style.padding,
    };
  });
}

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
]) {
  test(`task 56: aligns each text Generate Mockup with Artwork at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    const writes = await installTextFixture(page, true);
    const artwork = page.getByRole("button", {
      name: "Generate mockup for artwork 1",
      exact: true,
    });
    await expect(artwork).toBeEnabled();
    const navigation = page.locator(width >= 768 ? ".sidebar" : ".mobile-nav");
    const navigationBefore = await navigation.evaluate(
      (element) => element.getBoundingClientRect().top,
    );
    await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
    const first = page.getByRole("button", {
      name: "Generate mockup for line 1",
      exact: true,
    });
    await expect(first).toBeDisabled();
    await textInput(page).fill("Oak & Pine");
    await expect(first).toBeEnabled();
    await page.getByRole("button", { name: "+ Add Line", exact: true }).click();
    await textInput(page, 2).fill("COFFEE");
    const artworkGeometry = await geometry(artwork);
    const lineGeometry = [];
    for (const line of [1, 2]) {
      const generate = page.getByRole("button", {
        name: `Generate mockup for line ${line}`,
        exact: true,
      });
      await expect(generate).toBeEnabled();
      const measured = await geometry(generate);
      lineGeometry.push(measured);
      expect(
        Math.abs(measured.cardWidth - artworkGeometry.cardWidth),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(measured.cardLeft - artworkGeometry.cardLeft),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(measured.left - artworkGeometry.left),
      ).toBeLessThanOrEqual(1);
      expect(
        Math.abs(measured.right - artworkGeometry.right),
      ).toBeLessThanOrEqual(1);
      expect(measured.height).toBe(artworkGeometry.height);
      for (const property of [
        "font",
        "color",
        "background",
        "border",
        "borderRadius",
        "padding",
      ] as const) {
        expect(measured[property]).toBe(artworkGeometry[property]);
      }
      const remove = page.getByRole("button", {
        name: `Delete line ${line}`,
        exact: true,
      });
      const removeRect = await remove.boundingBox();
      expect(removeRect!.x).toBeGreaterThan(measured.right);
      const signType = page.getByRole("combobox", {
        name: `Line ${line} sign type`,
        exact: true,
      });
      await signType.focus();
      await page.keyboard.press("Tab");
      await expect(generate).toBeFocused();
      expect(
        await generate.evaluate(
          (element) => getComputedStyle(element).outlineStyle,
        ),
      ).toBe("solid");
      await page.keyboard.press("Tab");
      await expect(remove).toBeFocused();
    }
    const navigationAfter = await navigation.evaluate(
      (element) => element.getBoundingClientRect().top,
    );
    expect(Math.abs(navigationAfter - navigationBefore)).toBeLessThanOrEqual(1);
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
    expect(errors).toEqual([]);
    expect(writes).toEqual([]);
    await mkdir(evidence, { recursive: true });
    await writeFile(
      resolve(evidence, `${width}x${height}.json`),
      `${JSON.stringify(
        {
          environment:
            "isolated routed fixture; no tenant writes or provider calls",
          viewport: { width, height },
          artwork: artworkGeometry,
          lines: lineGeometry,
          navigationDisplacement: navigationAfter - navigationBefore,
          overflow: false,
          keyboardFocus: true,
          reducedMotion: true,
          errors,
          writes,
        },
        null,
        2,
      )}\n`,
    );
    await page.screenshot({
      path: resolve(evidence, `${width}x${height}.png`),
      fullPage: true,
    });
  });
}

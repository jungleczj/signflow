import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { writeFile } from "node:fs/promises";

const directory = new URL("./", import.meta.url);
const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
    [360, 800],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto(
      "http://127.0.0.1:4178/.scratch/proposal-builder-preview/index.html",
    );
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      await page.locator("#proposal-label").innerText(),
      "Build Proposal",
    );
    assert.equal(await page.locator("#proposal-cards").isVisible(), false);
    await page.locator("#proposal-action").click();
    assert.equal(await page.locator("#proposal-cards").isVisible(), true);
    assert.equal(
      await page
        .locator(".diagram-grid svg")
        .getByText("Illumination: Front-lit LED", { exact: true })
        .isVisible(),
      true,
    );
    assert.equal(
      await page
        .locator(".diagram-grid svg")
        .getByText("Mounting: Flush", { exact: true })
        .isVisible(),
      true,
    );
    const outline = await page
      .locator("#sign-outline")
      .evaluate((element) => ({
        y: Number(element.getAttribute("y")),
        height: Number(element.getAttribute("height")),
      }));
    assert.ok(
      outline.height > 30 && outline.height < 60,
      "Dashed outline must hug the sign glyphs",
    );
    assert.ok(
      outline.y > 115 && outline.y < 150,
      "Outline must sit on the glyphs, not the old loose box",
    );
    const cardOrder = await page
      .locator("#proposal-cards > section")
      .evaluateAll((sections) =>
        sections.map((section) =>
          section.querySelector("h2").textContent.trim(),
        ),
      );
    assert.deepEqual(cardOrder, [
      "Sign Specifications",
      "Price estimate",
      "Local Sign Codes",
      "Details",
    ]);
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: new URL(`proposal-${width}x${height}.png`, directory).pathname,
      fullPage: true,
    });
    if (width === 1440) {
      await page.locator(".diagram-grid").screenshot({
        path: new URL("dimension-lines.png", directory).pathname,
      });
    }
    const nav = page.locator(width > 700 ? ".sidebar" : ".mobile-nav");
    const before = await nav.boundingBox();
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const after = await nav.boundingBox();
    assert.equal(before.y, after.y, "Navigation must stay fixed");
    if (width <= 700) assert.equal(Math.round(after.y + after.height), height);
    const overflow = await page.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - innerWidth),
    );
    assert.equal(overflow, 0, "Horizontal overflow");
    await page.locator("#calculate").click();
    assert.equal(await page.locator("#pricing-dialog").isVisible(), true);
    await page.locator("#range-toggle").click();
    assert.equal(
      await page.locator("#price-total").innerText(),
      "$4,500.00 – $5,500.00",
    );
    await page.locator("#range-toggle").click();
    assert.equal(await page.locator("#price-total").innerText(), "$4,999.00");
    await page.screenshot({
      path: new URL(`pricing-details-${width}x${height}.png`, directory)
        .pathname,
    });
    await page.keyboard.press("Escape");
    await page.waitForFunction(
      () =>
        !document.querySelector("#pricing-dialog").open &&
        document.activeElement === document.querySelector("#calculate"),
    );
    await page.locator("#scenario").selectOption("existing");
    assert.equal(
      await page.locator("#proposal-label").innerText(),
      "Edit Proposal",
    );
    assert.equal(await page.locator("#proposal-cards").isVisible(), false);
    await page.locator("#proposal-action").focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#proposal-cards").isVisible(), true);
    assert.equal(
      await page
        .locator("#specifications")
        .evaluate((element) => element === document.activeElement),
      true,
      await page.evaluate(() => document.activeElement.outerHTML.slice(0, 300)),
    );
    assert.equal(
      await page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
      true,
    );
    assert.deepEqual(errors, []);
    results.push({
      viewport: `${width}x${height}`,
      overflow,
      errors: errors.length,
      cardOrder,
      fixedNavigation: true,
      scenarios: true,
      dialogRangeEscapeFocus: true,
      reducedMotion: true,
    });
    await page.close();
  }
  await writeFile(
    new URL("verification.json", directory),
    JSON.stringify({ verifiedAt: new Date().toISOString(), results }, null, 2) +
      "\n",
  );
  console.log(JSON.stringify({ passed: results.length, results }));
} finally {
  await browser.close();
}

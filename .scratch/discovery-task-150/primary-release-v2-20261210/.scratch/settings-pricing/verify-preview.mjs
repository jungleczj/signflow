import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const output = resolve(".scratch/settings-pricing");
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const results = [];
const dimensions = [
  [1440, 900],
  [1280, 720],
  [768, 1024],
  [390, 844],
  [360, 800],
];
try {
  for (const [width, height] of dimensions) {
    const page = await browser.newPage({
      viewport: { width, height },
      reducedMotion: "reduce",
    });
    const errors = [];
    const writes = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("request", (request) => {
      if (!["GET", "HEAD"].includes(request.method()))
        writes.push(request.method() + " " + request.url());
    });
    await page.goto(pathToFileURL(resolve(output, "index.html")).href);
    await page.locator("h1").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() =>
      Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    );
    if (overflow) throw new Error(`${width}: horizontal overflow ${overflow}`);
    const screenshot = resolve(output, `pricing-${width}x${height}.png`);
    await page.screenshot({ path: screenshot, fullPage: true });
    const shell = page.locator(width >= 768 ? ".sidebar" : ".mobile-nav");
    const before = await shell.boundingBox();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const after = await shell.boundingBox();
    if (
      !before ||
      !after ||
      before.y !== after.y ||
      before.height !== after.height
    )
      throw new Error(`${width}: fixed navigation drift`);
    await page.evaluate(() => window.scrollTo(0, 0));
    const base = page.getByRole("spinbutton", {
      name: "Base rate per inch",
      exact: true,
    });
    if ((await base.inputValue()) !== "26")
      throw new Error(`${width}: screenshot base rate mismatch`);
    await base.focus();
    const keyboardFocus = await base.evaluate(
      (element) =>
        document.activeElement === element &&
        getComputedStyle(element.parentElement).outlineStyle !== "none",
    );
    if (!keyboardFocus) throw new Error(`${width}: missing focus indicator`);
    await base.fill("28.75");
    if (
      (await page.locator("#preview-status").textContent()) !==
      "Unsaved preview changes"
    )
      throw new Error(`${width}: missing unsaved state`);
    await page.keyboard.press("Tab");
    if (
      !(await page
        .getByRole("spinbutton", { name: "Electrical hookup", exact: true })
        .evaluate((element) => document.activeElement === element))
    )
      throw new Error(`${width}: keyboard input order`);
    await base.fill("-1");
    if (await base.evaluate((element) => element.checkValidity()))
      throw new Error(`${width}: negative rate constraint absent`);
    await base.fill("28.75");
    const summary = page
      .locator("summary")
      .filter({ hasText: "Advanced material costs" });
    await summary.focus();
    await page.keyboard.press("Enter");
    if (await summary.evaluate((element) => element.parentElement.open))
      throw new Error(`${width}: keyboard collapse failed`);
    await page.keyboard.press("Enter");
    if (!(await summary.evaluate((element) => element.parentElement.open)))
      throw new Error(`${width}: keyboard expansion failed`);
    if (width <= 950) await page.locator(".mobileCategories > summary").click();
    await page.locator('[data-section="general"]:visible').click();
    if (!(await page.locator("#panel-general").isVisible()))
      throw new Error(`${width}: General switch failed`);
    await page
      .getByRole("spinbutton", { name: "Material markup", exact: true })
      .fill("2");
    await page.locator('[data-section="labor"]:visible').click();
    if (!(await page.locator("#panel-labor").isVisible()))
      throw new Error(`${width}: Labor switch failed`);
    await page.locator('[data-section="channel-letters"]:visible').click();
    if ((await base.inputValue()) !== "28.75")
      throw new Error(`${width}: preview lost edit while switching`);
    if (
      !(await page
        .getByRole("button", { name: "Save changes", exact: true })
        .isDisabled())
    )
      throw new Error(`${width}: save must be disabled`);
    if (
      !(await page
        .locator(".categoryNav:visible")
        .getByRole("button", { name: "Cabinet Signs", exact: true })
        .isDisabled())
    )
      throw new Error(`${width}: deferred types must be disabled`);
    await page.reload();
    if ((await base.inputValue()) !== "26")
      throw new Error(`${width}: local preview unexpectedly persisted`);
    const reducedMotion = await page.evaluate(
      () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
    if (!reducedMotion)
      throw new Error(`${width}: reduced motion not exercised`);
    if (errors.length) throw new Error(`${width}: errors ${errors.join("; ")}`);
    if (writes.length) throw new Error(`${width}: unexpected writes`);
    results.push({
      width,
      height,
      overflow,
      consoleErrors: errors.length,
      writeRequests: writes.length,
      shellDrift: 0,
      keyboardFocus,
      keyboardAccordion: true,
      reducedMotion,
      previewResetsOnReload: true,
      screenshot,
    });
    await page.close();
  }
  await writeFile(
    resolve(output, "verification-results.json"),
    JSON.stringify(
      { status: "IN_REVIEW", verifiedAt: new Date().toISOString(), results },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ passed: results.length, results }, null, 2));
} finally {
  await browser.close();
}

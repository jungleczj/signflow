import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const baseUrl = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3018";
const executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
const outputDir = resolve(
  ".scratch/phase-1-opportunity-discovery/visuals/single-button-candidate",
);
const viewports = [
  { name: "desktop-wide", width: 1440, height: 900 },
  { name: "desktop-compact", width: 1280, height: 720 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile-large", width: 390, height: 844 },
  { name: "mobile-small", width: 360, height: 800 },
];

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ executablePath });

try {
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(`${baseUrl}/opportunities`, { waitUntil: "networkidle" });
    await page
      .locator('button[aria-controls^="opportunity-detail-"]')
      .nth(1)
      .click();
    await page.getByRole("button", { name: "Create project" }).click();
    await page
      .getByRole("button", { name: "Open project" })
      .scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    if (overflow !== 0) {
      throw new Error(`${viewport.name}: horizontal overflow ${overflow}px`);
    }
    if (errors.length) {
      throw new Error(`${viewport.name}: ${errors.join(" | ")}`);
    }

    const googleMap = page.locator('iframe[title^="Google Map for"]');
    await page.screenshot({
      path: resolve(
        outputDir,
        `opportunity-single-button-success-${viewport.name}.png`,
      ),
      mask: (await googleMap.count()) ? [googleMap] : [],
      maskColor: "#e8e6e1",
    });
    console.log(
      `${viewport.name}: ${viewport.width}x${viewport.height}, overflow=0, errors=0`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}

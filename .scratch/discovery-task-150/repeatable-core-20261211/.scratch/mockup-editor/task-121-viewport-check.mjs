import { chromium } from "playwright";

const browser = await chromium.launch({ headless: true });
const widths = [375, 768, 1024, 1280, 1440];
for (const path of ["/dashboard", "/projects/11", "/projects/11/mockups/new?signId=39&photoId=20"]) {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") errors.push(message.text());
    });
    const response = await page.goto(`http://127.0.0.1:3001${path}`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    const result = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      canvas: getComputedStyle(document.querySelector(".app-shell") ?? document.body).backgroundColor,
      sidebar: getComputedStyle(document.querySelector(".sidebar") ?? document.body).backgroundColor,
      nav: Array.from(document.querySelectorAll(".sidebar nav a")).map(link => link.textContent.trim()),
    }));
    console.log(JSON.stringify({ path, width, status: response?.status(), ...result, errors }));
    await page.screenshot({ path: `/private/tmp/signflow-121-${path.replaceAll(/[/?&=]/g, "-")}-${width}.png`, fullPage: false });
    await page.close();
  }
}
await browser.close();

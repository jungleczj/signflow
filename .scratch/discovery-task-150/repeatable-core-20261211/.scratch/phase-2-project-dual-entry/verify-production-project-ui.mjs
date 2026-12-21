import { chromium } from "playwright";

const baseUrl = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3019";

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "laptop", width: 1280, height: 720 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
  { name: "small-mobile", width: 360, height: 800 },
];

const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
const report = [];
const workspaceReport = [];
for (const viewport of viewports) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${baseUrl}/projects/new`, {
    waitUntil: "networkidle",
  });
  const before = await page.evaluate(() => {
    const sidebar = document.querySelector(".sidebar")?.getBoundingClientRect();
    const mobile = document.querySelector(".mobile-nav")?.getBoundingClientRect();
    return {
      sidebarTop: sidebar?.top ?? null,
      sidebarPosition: sidebar
        ? getComputedStyle(document.querySelector(".sidebar")).position
        : null,
      mobileBottom: mobile?.bottom ?? null,
      overflow: document.documentElement.scrollWidth - innerWidth,
      logoHref: document.querySelector(".brand")?.getAttribute("href"),
      signOverlayVisible: Boolean(document.querySelector(".sign-editor-overlay")),
      signEditorRightRail: Boolean(
        document.querySelector(".project-map-canvas + .sign-editor-overlay"),
      ),
    };
  });
  await page.evaluate(() => scrollTo(0, Math.min(900, document.body.scrollHeight)));
  await page.waitForTimeout(50);
  const after = await page.evaluate(() => {
    const sidebar = document.querySelector(".sidebar")?.getBoundingClientRect();
    const mobile = document.querySelector(".mobile-nav")?.getBoundingClientRect();
    return {
      scrollY,
      sidebarTop: sidebar?.top ?? null,
      mobileBottom: mobile?.bottom ?? null,
      viewportHeight: innerHeight,
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  if (viewport.name === "desktop" || viewport.name === "mobile") {
    await page.screenshot({
      path: `/private/tmp/signflow-project-${viewport.name}.png`,
      fullPage: true,
    });
  }
  report.push({ viewport, before, after, errors });
  await page.close();

  const workspacePage = await browser.newPage({ viewport });
  const workspaceErrors = [];
  workspacePage.on("console", (message) => {
    if (message.type() === "error") workspaceErrors.push(message.text());
  });
  workspacePage.on("pageerror", (error) => workspaceErrors.push(error.message));
  await workspacePage.goto(
    `${baseUrl}/projects/preview-riverside`,
    { waitUntil: "networkidle" },
  );
  const workspaceBefore = await workspacePage.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    sidebarTop:
      document.querySelector(".sidebar")?.getBoundingClientRect().top ?? null,
    mobileBottom:
      document.querySelector(".mobile-nav")?.getBoundingClientRect().bottom ?? null,
    opportunityAttribution: Boolean(
      document.querySelector(".opportunity-attribution"),
    ),
    linkForm: Boolean(document.querySelector(".opportunity-link-form")),
    readOnlyNote: document.querySelector(".read-only-note")?.textContent ?? null,
  }));
  await workspacePage.evaluate(() =>
    scrollTo(0, Math.min(900, document.body.scrollHeight)),
  );
  await workspacePage.waitForTimeout(50);
  const workspaceAfter = await workspacePage.evaluate(() => ({
    scrollY,
    overflow: document.documentElement.scrollWidth - innerWidth,
    sidebarTop:
      document.querySelector(".sidebar")?.getBoundingClientRect().top ?? null,
    mobileBottom:
      document.querySelector(".mobile-nav")?.getBoundingClientRect().bottom ?? null,
    viewportHeight: innerHeight,
  }));
  workspaceReport.push({
    viewport,
    before: workspaceBefore,
    after: workspaceAfter,
    errors: workspaceErrors,
  });
  await workspacePage.close();
}

const interaction = await browser.newPage({ viewport: { width: 1280, height: 900 } });
await interaction.goto(`${baseUrl}/projects/new`, {
  waitUntil: "networkidle",
});
await interaction.locator('input[type="file"]').setInputFiles(
  "/Users/chenzhijiang/Documents/ChatGPT/totti/apps/web/public/brand/signflow-mark.svg",
);
await interaction.waitForFunction(
  () => document.querySelectorAll('.map-tabs [role="tab"]').length === 2,
);
await interaction.getByRole("button", { name: "Monument sign" }).click();
const interactionResult = {
  mapTabs: await interaction.locator('.map-tabs [role="tab"]').count(),
  signRows: await interaction.locator(".sign-editor-row").count(),
  expandedFields: await interaction.locator(".sign-editor-fields").count(),
  authAction: await interaction.getByRole("link", { name: "Sign in to create" }).count(),
};
await interaction.getByRole("link", { name: "Sign in to create" }).click();
await interaction.waitForURL(`${baseUrl}/login?next=%2Fprojects%2Fnew`);
interactionResult.loginRedirect = interaction.url();
await interaction.close();
await browser.close();

console.log(JSON.stringify({ report, workspaceReport, interactionResult }, null, 2));

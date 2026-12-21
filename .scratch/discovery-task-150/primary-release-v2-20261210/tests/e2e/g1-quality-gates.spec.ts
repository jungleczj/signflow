import { expect, test, type Browser } from "playwright/test";

import {
  addCookieHeader,
  baseUrl,
  routePublicOpportunityFixture,
} from "./helpers";

const targetViewports = [
  { name: "desktop-wide", width: 1440, height: 900 },
  { name: "desktop-compact", width: 1280, height: 720 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile-large", width: 390, height: 844 },
  { name: "mobile-small", width: 360, height: 800 },
] as const;

const demoWorkspacePaths = [
  "/opportunities",
  "/projects",
  "/survey",
  "/mockup",
  "/pricing",
  "/proposal",
  "/signature",
  "/handoff",
] as const;

test("G1-08: workspace branding returns to the existing public landing page", async ({
  page,
}) => {
  await routePublicOpportunityFixture(page);
  await page.goto(`${baseUrl}/opportunities`);

  const brand = page.getByRole("link", { name: "Back to SignFlow home" });
  const href = await brand.getAttribute("href");
  expect(href).toBeTruthy();

  const landingUrl = new URL(href ?? "", baseUrl);
  expect(landingUrl.pathname).toBe("/");
  await page.route(`${landingUrl.origin}/**`, async (route) => {
    await route.fulfill({
      contentType: "text/html",
      body: "<title>SignFlow public landing page</title>",
    });
  });

  await brand.click();
  await expect(page).toHaveURL(landingUrl.toString());
});

test("G1-08A: unauthenticated demo routes never redirect to login", async ({
  request,
}) => {
  for (const path of demoWorkspacePaths) {
    const response = await request.get(`${baseUrl}${path}`, {
      maxRedirects: 0,
    });

    expect(response.status() < 300 || response.status() >= 400, path).toBe(
      true,
    );
    expect(response.url(), path).not.toMatch(/\/login(?:\?|$)/);
  }
});

test("G1-09: critical Opportunity controls have accessible names and usable focus", async ({
  page,
}) => {
  await routePublicOpportunityFixture(page);
  await page.goto(`${baseUrl}/opportunities`);
  await expect(page).toHaveURL(/\/opportunities(?:\?|$)/);
  await expect(page.locator('a[href*="/login"]')).toHaveCount(0);
  await page.locator('button[aria-label$=" opportunity"]').first().click();

  for (const control of [
    page.getByRole("searchbox", { name: "Search opportunities" }),
    page.getByRole("combobox", { name: "Filter by score" }),
    page.getByRole("combobox", { name: "Sort opportunities" }),
    page.getByRole("button", { name: "Map view" }),
    page.getByRole("button", { name: "List view" }),
    page.getByRole("button", { name: "View source evidence" }),
  ]) {
    await expect(control).toBeVisible();
    await control.focus();
    await expect(control).toBeFocused();
  }

  const createProject = page.getByRole("button", { name: "Create project" });
  await expect(createProject).toBeVisible();
  await expect(createProject).toBeDisabled();
  await expect(createProject).toHaveText("Sign in to create a Project");

  const trigger = page.getByRole("button", { name: "View source evidence" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Source evidence" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("G1-10: five target viewports have no horizontal overflow or browser errors", async ({
  browser,
}) => {
  for (const viewport of targetViewports) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    await routePublicOpportunityFixture(page);
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("pageerror", (error) => errors.push(error.message));

    await page.goto(`${baseUrl}/opportunities`);
    await expect(
      page.getByRole("heading", { name: "Opportunities", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("status", { name: "Loading opportunities" }),
    ).toHaveCount(0);
    const results = page.getByRole("region", { name: "Opportunity results" });
    const map = page.getByRole("region", { name: "Opportunity map" });
    const googleMap = page.locator('iframe[title^="Google Map for"]');
    await expect(googleMap).toHaveCount(1);
    await expect(
      page.getByRole("group", { name: "Mapped opportunities" }),
    ).toHaveCount(0);
    await expect(
      page.getByText("Google Maps Embed API is unavailable."),
    ).toHaveCount(0);
    const mapBeforeSelection = await map.boundingBox();
    const rows = results.locator(
      'button[aria-controls^="opportunity-detail-"]',
    );
    await rows.nth(1).click();
    await expect(
      results.getByRole("complementary", { name: "Opportunity detail" }),
    ).toBeVisible();
    await expect(page.locator(".workspace-grid > .detail-panel")).toHaveCount(
      0,
    );
    const mapAfterSelection = await map.boundingBox();
    expect(mapBeforeSelection).not.toBeNull();
    expect(mapAfterSelection).not.toBeNull();
    expect(mapAfterSelection?.width).toBeCloseTo(
      mapBeforeSelection?.width ?? 0,
      0,
    );
    expect(mapAfterSelection?.height).toBeCloseTo(
      mapBeforeSelection?.height ?? 0,
      0,
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect
      .poll(() =>
        page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        })),
      )
      .toEqual({ scrollWidth: viewport.width, clientWidth: viewport.width });
    expect(errors, `${viewport.name}: console/page errors`).toEqual([]);
    await expect(page).toHaveScreenshot(`opportunities-${viewport.name}.png`, {
      mask: [googleMap],
      maskColor: "#e8e6e1",
    });
    await context.close();
  }
});

test("G1-11: query adapter renders loading, source-disabled, error, and permission states", async ({
  browser,
  request,
}) => {
  await verifyQueryState(browser, "loading");
  await verifyQueryState(browser, "source-disabled");
  await verifyQueryState(browser, "error");
  await verifyQueryState(browser, "permission");

  const unauthenticatedSync = await request.post(`${baseUrl}/api/sources/sync`);
  expect(unauthenticatedSync.status()).toBe(401);
  expect(await unauthenticatedSync.json()).toMatchObject({
    code: "AUTHENTICATION_REQUIRED",
  });
  expect(unauthenticatedSync.headers()["x-trace-id"]).toBeTruthy();
});

test("G1-12 REQUIRED: a second real tenant cannot read or mutate the first tenant opportunity", async ({
  request,
}) => {
  const alphaSession = process.env.G1_ALPHA_SESSION_COOKIE;
  const betaSession = process.env.G1_BETA_SESSION_COOKIE;
  const isolationOpportunityId = process.env.G1_ISOLATION_OPPORTUNITY_ID;
  expect(
    alphaSession,
    "G1_ALPHA_SESSION_COOKIE is required: use a real active alpha-tenant session, never a service-role key.",
  ).toBeTruthy();
  expect(
    betaSession,
    "G1_BETA_SESSION_COOKIE is required: use a real active beta-tenant session, never a service-role key.",
  ).toBeTruthy();
  expect(
    isolationOpportunityId,
    "G1_ISOLATION_OPPORTUNITY_ID is required: select a real alpha-tenant NEW/REVIEW opportunity; the gate must not advance it.",
  ).toBeTruthy();

  const list = await request.get(`${baseUrl}/api/opportunities?limit=500`, {
    headers: { cookie: alphaSession ?? "" },
  });
  expect(list.status()).toBe(200);
  const listBody = (await list.json()) as {
    items?: Array<{ id: string; stage: string; version: number }>;
  };
  const opportunity = listBody.items?.find(
    ({ id, stage }) =>
      id === isolationOpportunityId && (stage === "NEW" || stage === "REVIEW"),
  );
  expect(
    opportunity,
    "G1_ISOLATION_OPPORTUNITY_ID must belong to the alpha tenant and currently be NEW or REVIEW.",
  ).toBeTruthy();
  if (!opportunity) return;

  const detailEndpoint = `${baseUrl}/api/opportunities/${encodeURIComponent(opportunity.id)}`;
  const alphaBefore = await request.get(detailEndpoint, {
    headers: { cookie: alphaSession ?? "" },
  });
  expect(alphaBefore.status()).toBe(200);
  const alphaBeforeBody = (await alphaBefore.json()) as {
    item: { stage: string; version: number };
  };

  const betaRead = await request.get(detailEndpoint, {
    headers: { cookie: betaSession ?? "" },
  });
  expect([403, 404]).toContain(betaRead.status());
  expect(betaRead.headers()["x-trace-id"]).toBeTruthy();

  const action = opportunity.stage === "NEW" ? "START_REVIEW" : "CONFIRM";
  const reviewEndpoint = `${detailEndpoint}/review`;
  const betaCommand = await request.post(reviewEndpoint, {
    headers: {
      cookie: betaSession ?? "",
      "idempotency-key": `g1-isolation-${crypto.randomUUID()}`,
    },
    data: {
      action,
      expectedVersion: opportunity.version,
      reason: "G1 cross-tenant denial verification",
    },
  });
  expect([403, 404]).toContain(betaCommand.status());
  expect(betaCommand.headers()["x-trace-id"]).toBeTruthy();

  const alphaAfter = await request.get(detailEndpoint, {
    headers: { cookie: alphaSession ?? "" },
  });
  expect(alphaAfter.status()).toBe(200);
  const alphaAfterBody = (await alphaAfter.json()) as {
    item: { stage: string; version: number };
  };
  expect(alphaAfterBody.item).toMatchObject({
    stage: alphaBeforeBody.item.stage,
    version: alphaBeforeBody.item.version,
  });
});

async function verifyQueryState(
  browser: Browser,
  state: "loading" | "source-disabled" | "error" | "permission",
): Promise<void> {
  const context = await browser.newContext();
  await addCookieHeader(
    context,
    "sb-cqgahycxekkmjgowwldo-auth-token.0=illustrative-session",
  );
  const page = await context.newPage();
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  await page.route("**/api/opportunities?**", async (route) => {
    if (state === "loading") await gate;
    if (state === "error") {
      await route.fulfill({
        status: 502,
        contentType: "application/json",
        body: JSON.stringify({ code: "OPPORTUNITY_QUERY_FAILED" }),
      });
      return;
    }
    if (state === "permission") {
      await route.fulfill({
        status: 403,
        contentType: "application/json",
        body: JSON.stringify({ code: "OPPORTUNITY_ACCESS_DENIED" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        state: state === "source-disabled" ? "SOURCE_DISABLED" : "EMPTY",
        items: [],
        sourceHealth: [],
      }),
    });
  });

  await page.goto(`${baseUrl}/opportunities`, {
    waitUntil: "domcontentloaded",
  });
  if (state === "loading") {
    await expect(
      page.getByRole("status", { name: "Loading opportunities" }),
    ).toBeVisible();
    release?.();
  } else if (state === "source-disabled") {
    await expect(
      page.getByRole("alert", { name: "Opportunity source unavailable" }),
    ).toBeVisible();
  } else if (state === "error") {
    await expect(
      page.getByRole("alert", { name: "Opportunity query failed" }),
    ).toBeVisible();
  } else {
    await expect(
      page.getByRole("alert", { name: "Opportunity access denied" }),
    ).toBeVisible();
  }
  await context.close();
}

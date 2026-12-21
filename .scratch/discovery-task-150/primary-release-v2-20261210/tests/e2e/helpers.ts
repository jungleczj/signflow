import { expect, type BrowserContext, type Page } from "playwright/test";

import { opportunityTestRecords } from "../../apps/web/app/opportunities/opportunity.test-fixture";

export const baseUrl = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3018";

export async function openDemoWorkspace(
  page: Page,
  path: string,
): Promise<void> {
  await routePublicOpportunityFixture(page);
  await page.goto(new URL(path, baseUrl).toString());
  await expect(page).toHaveURL(/\/opportunities(?:\?|$)/);
  await expect(page.locator('a[href*="/login"]')).toHaveCount(0);
}

export async function routePublicOpportunityFixture(page: Page): Promise<void> {
  await page.route("**/api/public-opportunities?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "x-trace-id": "e2e-public-fixture" },
      body: JSON.stringify({
        items: opportunityTestRecords,
        sourceCount: 4,
        completedSources: 4,
        degradedSources: [],
        quarantined: 0,
        rawRecords: opportunityTestRecords.length,
        qualifiedRecords: opportunityTestRecords.length,
        filteredRecords: 0,
        nextCursor: null,
        traceId: "e2e-public-fixture",
      }),
    });
  });
}

export async function openAuthenticated(
  page: Page,
  path: string,
  sessionCookie = process.env.G1_ALPHA_SESSION_COOKIE,
): Promise<void> {
  expect(
    sessionCookie,
    "G1_ALPHA_SESSION_COOKIE must contain a real active-member session.",
  ).toBeTruthy();
  await addCookieHeader(page.context(), sessionCookie ?? "");
  await page.goto(new URL(path, baseUrl).toString());
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
}

export async function addCookieHeader(
  context: BrowserContext,
  cookieHeader: string,
): Promise<void> {
  const url = new URL(baseUrl);
  const cookies = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const separator = part.indexOf("=");
      if (separator < 1) throw new Error("G1_SESSION_COOKIE_INVALID");
      return {
        name: part.slice(0, separator),
        value: part.slice(separator + 1),
        domain: url.hostname,
        path: "/",
        httpOnly: true,
        secure: url.protocol === "https:",
        sameSite: "Lax" as const,
      };
    });
  if (!cookies.length) throw new Error("G1_SESSION_COOKIE_INVALID");
  await context.addCookies(cookies);
}

export async function selectFirstOpportunity(page: Page): Promise<{
  label: string;
  id: string;
}> {
  await expect(
    page.getByRole("status", { name: "Loading opportunities" }),
  ).toHaveCount(0);
  const rows = page.locator('button[aria-label$=" opportunity"]');
  expect(
    await rows.count(),
    "G1 requires at least one real Opportunity record.",
  ).toBeGreaterThan(0);
  const first = rows.first();
  const label = await first.getAttribute("aria-label");
  await first.click();
  await expect
    .poll(() => new URL(page.url()).searchParams.get("selected"))
    .not.toBeNull();
  const id = new URL(page.url()).searchParams.get("selected");
  expect(label).toBeTruthy();
  expect(id).toBeTruthy();
  return { label: label ?? "", id: id ?? "" };
}

import { expect, test, type Page } from "playwright/test";

import { previewOpportunities } from "../../apps/web/app/opportunities/preview-data";
import { addCookieHeader, baseUrl } from "./helpers";

const fakeSession =
  "sb-cqgahycxekkmjgowwldo-auth-token.0=g2-local-ui-fixture";

test("G2-01: manual Project creation enters and reopens the same workspace", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  await routeProjectWorkspace(page, "41");
  let createCount = 0;
  await page.route("**/api/projects", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    createCount += 1;
    const input = route.request().postDataJSON() as { origin?: string };
    expect(input.origin).toBe("MANUAL");
    expect(route.request().headers()["idempotency-key"]).toMatch(
      /^project-manual:v1:/,
    );
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "x-trace-id": "g2-manual-create" },
      body: JSON.stringify({
        projectId: "41",
        replayed: false,
        traceId: "g2-manual-create",
      }),
    });
  });

  await page.goto(`${baseUrl}/projects/new`);
  await page.getByRole("button", { name: "Create Project" }).click();
  await expect(page).toHaveURL(/\/projects\/41$/);
  await expect(
    page.getByRole("heading", {
      name: "Riverside monument & channel letters",
    }),
  ).toBeVisible();
  expect(createCount).toBe(1);

  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Riverside monument & channel letters",
    }),
  ).toBeVisible();
  expect(createCount).toBe(1);
});

test("G2-02: confirmed Opportunity creates and opens the shared Project workspace", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  const confirmed = {
    ...previewOpportunities[0],
    id: "91",
    organizationId: "7",
    stage: "CONFIRMED" as const,
  };
  await page.route("**/api/opportunities?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        state: "READY",
        organization: { name: "Northstar Signs", role: "owner" },
        items: [confirmed],
        sourceHealth: [],
        nextCursor: null,
        traceId: "g2-opportunity-list",
      }),
    });
  });
  await routeProjectWorkspace(page, "42");
  let conversionBody: Record<string, unknown> | null = null;
  await page.route("**/api/projects", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    conversionBody = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      headers: { "x-trace-id": "g2-conversion" },
      body: JSON.stringify({
        projectId: "42",
        replayed: false,
        traceId: "g2-conversion",
      }),
    });
  });

  await page.goto(`${baseUrl}/opportunities`);
  await page
    .getByRole("button", { name: `${confirmed.businessName} opportunity` })
    .click();
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(
    page.getByRole("button", { name: "Open project" }),
  ).toBeVisible();
  expect(conversionBody).toMatchObject({
    origin: "OPPORTUNITY_CONVERSION",
    originOpportunityId: "91",
  });
  await page.getByRole("button", { name: "Open project" }).click();
  await expect(page).toHaveURL(/\/projects\/42\?originOpportunityId=91$/);
  await expect(
    page.getByRole("heading", {
      name: "Riverside monument & channel letters",
    }),
  ).toBeVisible();
});

test("G2-03: CRM import uses the same Project HTTP boundary and capabilities", async ({
  page,
}) => {
  await addCookieHeader(page.context(), fakeSession);
  let captured: Record<string, unknown> | null = null;
  await page.route("**/api/projects", async (route) => {
    captured = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ projectId: "43", replayed: false }),
    });
  });
  await page.goto(`${baseUrl}/projects`);
  const response = await page.evaluate(async (endpoint) => {
    const request = await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "project-crm:v1:salesforce:account-7",
      },
      body: JSON.stringify({
        origin: "CRM_IMPORT",
        originOpportunityId: null,
        externalImportRef: "salesforce:account-7",
        client: { name: "Imported Client" },
        project: { name: "Imported signs", notes: "" },
        site: {
          addressLine1: "100 Congress Avenue",
          city: "Austin",
          region: "TX",
          postalCode: "78701",
          countryCode: "US",
          latitude: null,
          longitude: null,
        },
        contacts: [],
        maps: [],
        verticalPayload: { surveyorUserIds: [], signs: [] },
      }),
    });
    return { status: request.status, body: await request.json() };
  }, `${baseUrl}/api/projects`);

  expect(response).toMatchObject({ status: 201, body: { projectId: "43" } });
  expect(captured).toMatchObject({
    origin: "CRM_IMPORT",
    externalImportRef: "salesforce:account-7",
    client: { name: "Imported Client" },
  });
});

test("G2-04: unauthenticated Project writes fail closed with a trace id", async ({
  request,
}) => {
  const response = await request.post(`${baseUrl}/api/projects`, {
    headers: { "idempotency-key": "g2-unauthenticated" },
    data: {},
  });
  expect(response.status()).toBe(401);
  expect(response.headers()["x-trace-id"]).toBeTruthy();
  expect(await response.json()).toMatchObject({
    code: "AUTHENTICATION_REQUIRED",
  });
});

test("G2-CLOUD-01 REQUIRED: duplicate conversion, cross-tenant denial, and link identity", async ({
  request,
}) => {
  expect(
    process.env.RUN_G2_REAL,
    "RUN_G2_REAL=I_AM_THE_PRODUCT_OWNER is required after the reviewed migration is applied.",
  ).toBe("I_AM_THE_PRODUCT_OWNER");
  const alphaSession = requiredEnvironment("G2_ALPHA_SESSION_COOKIE");
  const betaSession = requiredEnvironment("G2_BETA_SESSION_COOKIE");
  const conversionPayload = JSON.parse(
    requiredEnvironment("G2_CONFIRMED_CONVERSION_PAYLOAD"),
  ) as Record<string, unknown>;
  const idempotencyKey = requiredEnvironment("G2_CONVERSION_IDEMPOTENCY_KEY");

  const conversions = await Promise.all(
    Array.from({ length: 20 }, () =>
      request.post(`${baseUrl}/api/projects`, {
        headers: { cookie: alphaSession, "idempotency-key": idempotencyKey },
        data: conversionPayload,
      }),
    ),
  );
  expect(conversions.every((response) => response.ok())).toBe(true);
  const conversionBodies = await Promise.all(
    conversions.map(async (response) =>
      (await response.json()) as { projectId: string },
    ),
  );
  expect(new Set(conversionBodies.map(({ projectId }) => projectId)).size).toBe(1);
  const projectId = conversionBodies[0]?.projectId;
  expect(projectId).toBeTruthy();

  const betaRead = await request.get(`${baseUrl}/api/projects/${projectId}`, {
    headers: { cookie: betaSession },
  });
  expect([403, 404]).toContain(betaRead.status());
  expect(betaRead.headers()["x-trace-id"]).toBeTruthy();

  const opportunityId = requiredEnvironment("G2_RELATED_OPPORTUNITY_ID");
  const expectedVersion = Number(requiredEnvironment("G2_PROJECT_VERSION"));
  const link = await request.post(
    `${baseUrl}/api/projects/${projectId}/opportunities`,
    {
      headers: {
        cookie: alphaSession,
        "idempotency-key": `g2-link:${projectId}:${opportunityId}:${expectedVersion}`,
      },
      data: { opportunityId, expectedVersion },
    },
  );
  expect(link.ok()).toBe(true);
  const linkBody = (await link.json()) as {
    result: { projectId: string; resultingVersion: number; audit: unknown };
  };
  expect(linkBody.result).toMatchObject({ projectId });
  expect(linkBody.result.audit).toBeTruthy();

  const unlink = await request.delete(
    `${baseUrl}/api/projects/${projectId}/opportunities`,
    {
      headers: {
        cookie: alphaSession,
        "idempotency-key": `g2-unlink:${projectId}:${opportunityId}:${linkBody.result.resultingVersion}`,
      },
      data: {
        opportunityId,
        expectedVersion: linkBody.result.resultingVersion,
      },
    },
  );
  expect(unlink.ok()).toBe(true);
  expect(await unlink.json()).toMatchObject({ result: { projectId } });
});

async function routeProjectWorkspace(
  page: Page,
  projectId: string,
) {
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "x-trace-id": `g2-workspace-${projectId}` },
      body: JSON.stringify({ workspace: workspaceFixture(projectId) }),
    });
  });
}

function workspaceFixture(projectId: string) {
  return {
    project: {
      id: projectId,
      organization_id: "7",
      client_name: "Northstar Dental Group",
      name: "Riverside monument & channel letters",
      notes: "Fixture Project",
      origin: "MANUAL",
      current_milestone: "details_complete",
      version: 1,
    },
    sites: [
      {
        id: "1",
        organization_id: "7",
        address_line_1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postal_code: "78741",
      },
    ],
    contacts: [],
    surveyors: [],
    maps: [
      {
        id: "1",
        organization_id: "7",
        label: "Satellite map",
        map_type: "SATELLITE",
      },
    ],
    signs: [],
    opportunityLinks: [],
    stageEvents: [],
  };
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  expect(value, `${name} is required for the Product Owner cloud gate.`).toBeTruthy();
  return value ?? "";
}

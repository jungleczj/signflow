import { expect, test, type APIRequestContext } from "playwright/test";

import { baseUrl, openAuthenticated, selectFirstOpportunity } from "./helpers";

type RealOpportunity = Readonly<{
  id: string;
  organizationId: string;
  evidence: readonly Readonly<{
    sourceKey: string;
    recordId: string;
    observedAt: string;
    url: string;
    rawHash: string;
    license: "PUBLIC_DOMAIN" | "APPROVED";
  }>[];
}>;

type RealCohort = Readonly<{
  state: string;
  organization: Readonly<{
    id: string;
    actorUserId: string;
    role: string;
  }>;
  items: readonly RealOpportunity[];
  sourceHealth: readonly Readonly<{
    source_key: string;
    source_status: string;
    last_success_at: string | null;
  }>[];
  traceId: string;
  nextCursor?: Readonly<{ createdAt: string; id: string }> | null;
}>;

test("G1-R01 REQUIRED: authenticated first-sync data is tenant-scoped and fully traceable", async ({
  request,
}) => {
  const cohort = await loadRealCohort(request);

  expect(cohort.state).not.toBe("PREVIEW");
  expect(cohort.organization.id).toBeTruthy();
  expect(cohort.organization.actorUserId).toBeTruthy();
  expect(cohort.organization.role).toBeTruthy();
  expect(
    cohort.items.length,
    "At least one real sync result is required.",
  ).toBeGreaterThan(0);
  expect(
    cohort.sourceHealth,
    "All four approved Public Domain sources must be registered.",
  ).toHaveLength(4);
  expect(
    cohort.sourceHealth.every(
      ({ source_status, last_success_at }) =>
        source_status === "enabled" && Boolean(last_success_at),
    ),
    "Every approved source must have a successful real run.",
  ).toBe(true);

  for (const opportunity of cohort.items) {
    expect(opportunity.organizationId).toBe(cohort.organization.id);
    expect(
      opportunity.evidence.length,
      `Opportunity ${opportunity.id} must retain source evidence.`,
    ).toBeGreaterThan(0);
    for (const evidence of opportunity.evidence) {
      expect(evidence.sourceKey).toBeTruthy();
      expect(evidence.recordId).toBeTruthy();
      expect(evidence.observedAt).toBeTruthy();
      expect(evidence.url).toMatch(/^https:\/\//);
      expect(evidence.rawHash).toMatch(/^sha256:[a-f0-9]{64}$/i);
      expect(["PUBLIC_DOMAIN", "APPROVED"]).toContain(evidence.license);
    }
  }
});

test("G1-R02 REQUIRED: authenticated UI renders the real cohort without preview fallback", async ({
  page,
}) => {
  await openAuthenticated(page, "/opportunities");
  await expect(
    page.getByText("Preview workspace", { exact: true }),
  ).toHaveCount(0);
  await selectFirstOpportunity(page);
  await expect(
    page.getByRole("complementary", { name: "Opportunity detail" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "View source evidence" }).click();
  await expect(
    page.getByRole("dialog", { name: "Source evidence" }),
  ).toBeVisible();
});

test("G1-R03 REQUIRED: a second real tenant cannot read the first tenant's opportunity", async ({
  request,
}) => {
  const cohort = await loadRealCohort(request);
  const betaSession = requiredSession(
    "G1_BETA_SESSION_COOKIE",
    process.env.G1_BETA_SESSION_COOKIE,
  );
  const target = cohort.items[0];
  expect(
    target,
    "At least one alpha-tenant Opportunity is required.",
  ).toBeTruthy();
  if (!target) return;

  const response = await request.get(
    `${baseUrl}/api/opportunities/${encodeURIComponent(target.id)}`,
    { headers: { cookie: betaSession } },
  );
  expect([403, 404]).toContain(response.status());
  expect(response.headers()["x-trace-id"]).toBeTruthy();
});

async function loadRealCohort(request: APIRequestContext): Promise<RealCohort> {
  const alphaSession = requiredSession(
    "G1_ALPHA_SESSION_COOKIE",
    process.env.G1_ALPHA_SESSION_COOKIE,
  );
  const items: RealOpportunity[] = [];
  const seenIds = new Set<string>();
  const seenCursors = new Set<string>();
  let cursor: RealCohort["nextCursor"] = null;
  let firstPage: RealCohort | null = null;

  for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
    const query = new URLSearchParams({ limit: "500" });
    if (cursor) {
      query.set("afterCreatedAt", cursor.createdAt);
      query.set("afterId", cursor.id);
    }
    const response = await request.get(
      `${baseUrl}/api/opportunities?${query}`,
      { headers: { accept: "application/json", cookie: alphaSession } },
    );
    expect(response.status()).toBe(200);
    expect(response.headers()["x-trace-id"]).toBeTruthy();
    const page = (await response.json()) as RealCohort;
    firstPage ??= page;
    expect(page.organization.id).toBe(firstPage.organization.id);
    for (const item of page.items) {
      expect(seenIds.has(item.id), `Duplicate Opportunity ${item.id}`).toBe(
        false,
      );
      seenIds.add(item.id);
      items.push(item);
    }
    cursor = page.nextCursor ?? null;
    if (!cursor) return { ...firstPage, items, nextCursor: null };
    const cursorKey = `${cursor.createdAt}:${cursor.id}`;
    expect(
      seenCursors.has(cursorKey),
      `Pagination cursor did not advance at ${cursorKey}`,
    ).toBe(false);
    seenCursors.add(cursorKey);
  }

  throw new Error("G1_REAL_OPPORTUNITY_PAGE_LIMIT_EXCEEDED");
}

function requiredSession(name: string, value: string | undefined): string {
  expect(
    value,
    `${name} must contain a real active-member session, never a service-role key.`,
  ).toBeTruthy();
  return value ?? "";
}

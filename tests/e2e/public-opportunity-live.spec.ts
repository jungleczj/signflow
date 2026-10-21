import { expect, test } from "playwright/test";

import { baseUrl } from "./helpers";

const runLive = process.env.RUN_G1_PUBLIC_LIVE === "1";

test.skip(!runLive, "Set RUN_G1_PUBLIC_LIVE=1 for the real four-source gate.");

test("G1-PUBLIC-LIVE: exhausts the final qualified opportunity catalog", async ({
  request,
}) => {
  const sites = new Map<
    string,
    { evidence: Array<{ sourceKey: string; recordId: string }> }
  >();
  const sourceKeys = new Set<string>();
  const seenCursors = new Set<string>();
  let cursor: string | null = null;
  let rawRecords = 0;
  let qualifiedRecords = 0;
  let filteredRecords = 0;
  let completedSources = 0;
  let totalCount: number | null = null;

  for (let pageNumber = 0; pageNumber < 25; pageNumber += 1) {
    const url = new URL("/api/public-opportunities", baseUrl);
    url.searchParams.set("limit", "20");
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await request.get(url.toString());
    expect(response.status()).toBe(200);
    const page = (await response.json()) as {
      items: Array<{
        id: string;
        evidence: Array<{ sourceKey: string; recordId: string }>;
      }>;
      rawRecords: number;
      qualifiedRecords: number;
      filteredRecords: number;
      completedSources: number;
      degradedSources: string[];
      totalCount: number;
      nextCursor: string | null;
    };
    expect(page.degradedSources).toEqual([]);
    rawRecords = page.rawRecords;
    qualifiedRecords = page.qualifiedRecords;
    filteredRecords = page.filteredRecords;
    completedSources = page.completedSources;
    totalCount ??= page.totalCount;
    expect(page.totalCount).toBe(totalCount);
    expect(page.items).toHaveLength(
      page.nextCursor ? 20 : page.totalCount % 20 || 20,
    );

    for (const item of page.items) {
      const existing = sites.get(item.id);
      const evidence = [...(existing?.evidence ?? []), ...item.evidence];
      sites.set(item.id, { evidence });
      for (const record of item.evidence) sourceKeys.add(record.sourceKey);
    }

    if (!page.nextCursor) {
      cursor = null;
      break;
    }
    expect(seenCursors.has(page.nextCursor)).toBe(false);
    seenCursors.add(page.nextCursor);
    cursor = page.nextCursor;
  }

  expect(cursor, "all final-result pages must be exhausted").toBeNull();
  expect(completedSources).toBe(4);
  const approvedSources = new Set([
    "austin.sign_banner_permits",
    "austin.construction_permits.commercial",
    "austin.certificates_of_occupancy",
    "texas.sales_tax_locations.austin",
  ]);
  expect(sourceKeys.size).toBeGreaterThan(0);
  expect([...sourceKeys].every((sourceKey) => approvedSources.has(sourceKey))).toBe(
    true,
  );
  expect(
    [...sourceKeys].some((sourceKey) =>
      [
        "austin.sign_banner_permits",
        "austin.construction_permits.commercial",
        "texas.sales_tax_locations.austin",
      ].includes(sourceKey),
    ),
  ).toBe(true);
  expect(rawRecords).toBeGreaterThan(0);
  expect(qualifiedRecords).toBeGreaterThan(0);
  expect(filteredRecords).toBeGreaterThan(0);
  expect(sites.size).toBeGreaterThan(4);
  expect(sites.size).toBe(totalCount);
  expect(
    [...sites.values()].filter(({ evidence }) =>
      evidence.every(
        ({ sourceKey }) => sourceKey === "austin.certificates_of_occupancy",
      ),
    ),
  ).toHaveLength(0);
});

import { describe, expect, it, vi } from "vitest";
import {
  lookupPermitContacts,
  type PermitContactOpportunity,
} from "./permit-contact-service";

const signSource = "austin.sign_banner_permits";
const constructionSource = "austin.construction_permits.commercial";
const now = () => new Date("2026-12-03T12:00:00.000Z");
const opportunity = (
  id = "qa-opportunity-1",
  sourceKey = signSource,
  recordId = "101",
): PermitContactOpportunity => ({
  id,
  organizationId: "qa-organization",
  businessName: "QA Target Business",
  address: "100 Example St, Suite 2, Austin, TX 78701",
  evidence: [{ sourceKey, recordId }],
});
const run = (
  opportunities: readonly PermitContactOpportunity[],
  request: (
    url: string,
    signal: AbortSignal,
  ) => Promise<{ status: number; body: unknown }>,
  signal = new AbortController().signal,
) => lookupPermitContacts({ opportunities, signal }, { request, now });

describe("municipal permit contact lookup", () => {
  it("keeps the sign applicant and unrelated associated organization separate, without inventing contact details", async () => {
    const result = await run([opportunity()], async () => ({
      status: 200,
      body: [
        {
          permit_id: "101",
          applicant_name: "QA Applicant",
          applicant_organization: "QA Associated Organization",
        },
      ],
    }));
    const found = result.results[0]!;
    expect(found.state).toBe("FOUND");
    expect(
      found.contacts.map(({ name, role, email, phone }) => ({
        name,
        role,
        email,
        phone,
      })),
    ).toEqual([
      {
        name: "QA Applicant",
        role: "Permit applicant",
        email: null,
        phone: null,
      },
      {
        name: "QA Associated Organization",
        role: "Associated organization (relationship unverified)",
        email: null,
        phone: null,
      },
    ]);
    for (const contact of found.contacts) {
      expect(contact).toMatchObject({
        opportunityId: "qa-opportunity-1",
        businessName: "QA Target Business",
        address: opportunity().address,
        status: "UNVERIFIED",
        permission: "PUBLIC_SOURCE",
      });
      expect(contact.provenance).toMatchObject({
        sourceKey: signSource,
        recordId: "101",
        url: "https://data.austintexas.gov/resource/8wgz-z8nv.json?permit_id=101",
        observedAt: now().toISOString(),
        license: "PUBLIC_DOMAIN",
      });
      expect(contact.provenance.rawHash).toMatch(/^sha256:[a-f0-9]{64}$/);
    }
    expect(found.contactEvidence).toEqual([found.contacts[0]!.provenance]);
  });

  it("projects source applicant and contractor roles and phones without claiming an owner or merchant identity", async () => {
    const result = await run(
      [opportunity("qa-construction", constructionSource, "202")],
      async () => ({
        status: 200,
        body: [
          {
            project_id: "202",
            applicant_full_name: "QA Applicant",
            applicant_org: "QA Architect LLC",
            applicant_phone: "512-555-0100",
            contractor_full_name: "QA Contractor",
            contractor_company_name: "QA Construction LLC",
            contractor_trade: "General Contractor",
            contractor_phone: "+1 (512) 555-0101",
            owner_email: "must-not-escape@example.test",
          },
        ],
      }),
    );
    expect(result.results[0]!.contacts).toMatchObject([
      {
        name: "QA Applicant",
        role: "Permit applicant · QA Architect LLC",
        phone: "512-555-0100",
        email: null,
      },
      {
        name: "QA Contractor",
        role: "Permit contractor · General Contractor · QA Construction LLC",
        phone: "+1 (512) 555-0101",
        email: null,
      },
    ]);
    expect(result.results[0]!.contactEvidence[0]!.url).toBe(
      "https://data.austintexas.gov/resource/3syk-w9eu.json?project_id=202",
    );
    expect(JSON.stringify(result)).not.toContain("must-not-escape");
  });

  it("batches IDs once per official source and forwards no business name, address or arbitrary query", async () => {
    const urls: string[] = [];
    await run(
      [
        opportunity(),
        opportunity("qa-second", signSource, "102"),
        opportunity("qa-third", constructionSource, "202"),
      ],
      async (url) => {
        urls.push(url);
        return { status: 200, body: [] };
      },
    );
    expect(urls).toHaveLength(2);
    const sign = new URL(urls.find((url) => url.includes("8wgz-z8nv"))!);
    expect(sign.origin + sign.pathname).toBe(
      "https://data.austintexas.gov/resource/8wgz-z8nv.json",
    );
    expect(Object.fromEntries(sign.searchParams)).toEqual({
      $select: "permit_id,applicant_name,applicant_organization",
      $where: "permit_id in ('101','102')",
      $limit: "2",
    });
    expect(urls.join(" ")).not.toContain("QA Target");
    expect(urls.join(" ")).not.toContain("Example");
    const construction = new URL(
      urls.find((url) => url.includes("3syk-w9eu"))!,
    );
    expect(construction.searchParams.get("$where")).toBe(
      "project_id in ('202') AND permit_class_mapped='Commercial'",
    );
  });

  it("preserves missing data and refuses to borrow contacts from another record", async () => {
    const result = await run([opportunity()], async () => ({
      status: 200,
      body: [
        { permit_id: "999", applicant_name: "Other QA Applicant" },
        { permit_id: "101", applicant_name: " ", applicant_organization: null },
      ],
    }));
    expect(result.results[0]).toMatchObject({
      state: "NOT_FOUND",
      contacts: [],
      contactEvidence: [],
    });
    const unsupported = await run(
      [
        opportunity(
          "qa-tax",
          "texas.sales_tax_locations.austin",
          "not-a-permit",
        ),
      ],
      async () => {
        throw new Error("must not request");
      },
    );
    expect(unsupported.results[0]).toMatchObject({
      state: "UNSUPPORTED",
      contacts: [],
      contactEvidence: [],
    });
  });

  it("returns available contacts while preserving partial source failure on the same opportunity", async () => {
    const item = {
      ...opportunity(),
      evidence: [
        ...opportunity().evidence,
        { sourceKey: constructionSource, recordId: "202" },
      ],
    };
    const result = await run([item], async (url) =>
      url.includes("8wgz-z8nv")
        ? {
            status: 200,
            body: [{ permit_id: "101", applicant_name: "QA Applicant" }],
          }
        : { status: 502, body: { error: "PRIVATE_UPSTREAM_DETAIL" } },
    );
    expect(result.results[0]).toMatchObject({
      state: "SOURCE_UNAVAILABLE",
      contacts: [{ name: "QA Applicant" }],
    });
    expect(JSON.stringify(result)).not.toContain("PRIVATE_UPSTREAM");
  });

  it.each([
    null,
    { error: "schema drift" },
    [{ applicant_name: "QA Applicant" }],
    [{ permit_id: "101", applicant_name: 42 }],
  ])(
    "marks malformed upstream payload unavailable instead of a false no-match: %j",
    async (body) => {
      expect(
        (await run([opportunity()], async () => ({ status: 200, body })))
          .results[0]!.state,
      ).toBe("SOURCE_UNAVAILABLE");
    },
  );

  it("keeps IDs separate for the same public contact on different opportunities and deduplicates repeated evidence", async () => {
    const item = {
      ...opportunity(),
      evidence: [...opportunity().evidence, ...opportunity().evidence],
    };
    const result = await run([item, opportunity("qa-second")], async () => ({
      status: 200,
      body: [{ permit_id: "101", applicant_name: "QA Applicant" }],
    }));
    expect(result.results.map((result) => result.contacts.length)).toEqual([
      1, 1,
    ]);
    expect(result.results[0]!.contacts[0]!.id).not.toBe(
      result.results[1]!.contacts[0]!.id,
    );
    expect(result.results[0]!.contacts[0]!.provenance.rawHash).toBe(
      result.results[1]!.contacts[0]!.provenance.rawHash,
    );
  });

  it("hashes only selected public contact fields", async () => {
    const request = (extra: string) => async () => ({
      status: 200,
      body: [
        {
          permit_id: "101",
          applicant_name: "QA Applicant",
          unselected_private_field: extra,
        },
      ],
    });
    const a = await run([opportunity()], request("first"));
    const b = await run([opportunity()], request("second"));
    expect(a).toEqual(b);
  });

  it.each(
    [
      [opportunity("duplicate"), opportunity("duplicate")],
      [
        opportunity(),
        { ...opportunity("other"), organizationId: "other-organization" },
      ],
      [opportunity("qa-injection", signSource, "101') or 1=1 --")],
      [opportunity("qa-too-long", signSource, "1".repeat(21))],
      Array.from({ length: 21 }, (_, i) => opportunity(`qa-${i}`)),
      [
        {
          ...opportunity(),
          evidence: Array.from({ length: 9 }, (_, i) => ({
            sourceKey: signSource,
            recordId: String(i + 1),
          })),
        },
      ],
    ].map((items) => ({ items })),
  )(
    "rejects invalid, cross-workspace and unbounded commands before requesting",
    async ({ items }) => {
      const request = vi.fn(async () => ({ status: 200, body: [] }));
      await expect(run(items, request)).rejects.toThrow(
        "PERMIT_CONTACTS_INPUT_INVALID",
      );
      expect(request).not.toHaveBeenCalled();
    },
  );

  it("propagates abort before requests and after a pending request instead of reporting a source failure", async () => {
    const controller = new AbortController();
    controller.abort(new Error("QA_ABORT"));
    const request = vi.fn(async () => ({ status: 200, body: [] }));
    await expect(
      run([opportunity()], request, controller.signal),
    ).rejects.toThrow("QA_ABORT");
    expect(request).not.toHaveBeenCalled();
    const during = new AbortController();
    await expect(
      run(
        [opportunity()],
        async () => {
          during.abort(new Error("QA_ABORT_DURING"));
          return { status: 200, body: [] };
        },
        during.signal,
      ),
    ).rejects.toThrow("QA_ABORT_DURING");
  });
});

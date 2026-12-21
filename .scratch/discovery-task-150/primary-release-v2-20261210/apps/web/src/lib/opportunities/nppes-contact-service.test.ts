import { afterEach, describe, expect, it, vi } from "vitest";

import { lookupNppesOrganizationContacts } from "./nppes-contact-service";

const input = {
  opportunityId: "opportunity-fixture",
  organizationId: "organization-fixture",
  businessName: "Example Clinic LLC",
  address: "100 Example Street, Suite 2, Austin, TX 78701",
};
const location = {
  address_purpose: "LOCATION",
  country_code: "US",
  address_1: "100 EXAMPLE ST",
  address_2: "STE 2",
  city: "AUSTIN",
  state: "TX",
  postal_code: "787010000",
  telephone_number: "512-555-0100",
};
function organization(overrides: Record<string, unknown> = {}) {
  return {
    enumeration_type: "NPI-2",
    number: "1234567890",
    basic: {
      organization_name: "EXAMPLE CLINIC INC.",
      status: "A",
      authorized_official_first_name: "PRIVATE_FIELD_MUST_NOT_ESCAPE",
    },
    addresses: [location],
    ...overrides,
  };
}
const at = () => new Date("2026-12-03T00:00:00.000Z");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("lookupNppesOrganizationContacts", () => {
  it("queries only the fixed organization API and returns unverified public office provenance", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(Response.json({ results: [organization()] }));
    const result = await lookupNppesOrganizationContacts(input, {
      fetch,
      now: at,
    });
    expect(result.state).toBe("FOUND");
    expect(result.contacts).toHaveLength(1);
    expect(result.contacts[0]).toMatchObject({
      opportunityId: input.opportunityId,
      organizationId: input.organizationId,
      businessName: input.businessName,
      address: input.address,
      name: null,
      email: null,
      role: "Organization office",
      phone: location.telephone_number,
      status: "UNVERIFIED",
      permission: "PUBLIC_SOURCE",
      provenance: {
        sourceKey: "cms.nppes.organizations",
        recordId: "1234567890",
        url: "https://npiregistry.cms.hhs.gov/provider-view/1234567890",
        observedAt: at().toISOString(),
        rawHash: expect.stringMatching(/^sha256:[a-f0-9]{64}$/),
        license: "PUBLIC_DOMAIN",
      },
    });
    expect(result.contactEvidence).toEqual([result.contacts[0]?.provenance]);
    expect(JSON.stringify(result)).not.toContain(
      "PRIVATE_FIELD_MUST_NOT_ESCAPE",
    );
    const url = new URL(String(fetch.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe(
      "https://npiregistry.cms.hhs.gov/api/",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      version: "2.1",
      enumeration_type: "NPI-2",
      organization_name: input.businessName,
      city: "Austin",
      state: "TX",
      postal_code: "78701",
      limit: "20",
    });
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({ redirect: "error" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    { enumeration_type: "NPI-1" },
    { basic: { organization_name: "Other Clinic", status: "A" } },
    { basic: { organization_name: "Example Clinic", status: "D" } },
    { addresses: [{ ...location, address_purpose: "MAILING" }] },
    { addresses: [{ ...location, telephone_number: "" }] },
    { addresses: [{ ...location, address_2: "STE 3" }] },
    { addresses: [{ ...location, address_1: "200 Example ST" }] },
    { addresses: [{ ...location, city: "Dallas" }] },
    { addresses: [{ ...location, state: "CA" }] },
    { addresses: [{ ...location, postal_code: "78702" }] },
    { addresses: [{ ...location, country_code: "CA" }] },
  ])(
    "returns NO_MATCH for a nonmatching public organization subset: %j",
    async (overrides) => {
      const fetch = vi
        .fn()
        .mockResolvedValue(
          Response.json({ results: [organization(overrides)] }),
        );
      expect(await lookupNppesOrganizationContacts(input, { fetch })).toEqual({
        state: "NO_MATCH",
        contacts: [],
        contactEvidence: [],
      });
    },
  );

  it("accepts an exact alternate organization name and never fills a missing unit", async () => {
    const fetch = vi.fn().mockImplementation(async () =>
      Response.json({
        results: [
          organization({
            basic: {
              organization_name: "Example Healthcare Group",
              status: "A",
            },
            other_names: [{ organization_name: "Example Clinic, L.L.C." }],
          }),
        ],
      }),
    );
    expect(
      (await lookupNppesOrganizationContacts(input, { fetch })).state,
    ).toBe("FOUND");
    expect(
      (
        await lookupNppesOrganizationContacts(
          {
            ...input,
            address: "100 Example St, Austin, TX 78701",
          },
          { fetch },
        )
      ).state,
    ).toBe("NO_MATCH");
  });

  it("hashes only the selected public organization subset", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ results: [organization()] }))
      .mockResolvedValueOnce(
        Response.json({
          results: [
            organization({
              basic: {
                organization_name: "EXAMPLE CLINIC INC.",
                status: "A",
                authorized_official_first_name: "OTHER_PRIVATE_VALUE",
              },
              endpoints: [{ endpoint: "PRIVATE_FIELD_MUST_NOT_ESCAPE" }],
            }),
          ],
        }),
      );
    const first = await lookupNppesOrganizationContacts(input, {
      fetch,
      now: at,
    });
    const second = await lookupNppesOrganizationContacts(input, {
      fetch,
      now: at,
    });
    expect(second).toEqual(first);
  });

  it("normalizes address casing without weakening exact unit matching", async () => {
    const fetch = vi.fn().mockResolvedValue(
      Response.json({
        results: [
          organization({
            addresses: [
              {
                ...location,
                address_1: "100 Example Street",
                address_2: "suite 2",
                city: " austin ",
                state: "tx",
              },
            ],
          }),
        ],
      }),
    );
    expect(
      (await lookupNppesOrganizationContacts(input, { fetch })).state,
    ).toBe("FOUND");
  });

  it.each([
    { ...input, businessName: "Business opportunity at Example Street" },
    { ...input, businessName: "Commercial project" },
    { ...input, address: "Austin, TX 78701" },
    { ...input, address: "100 Example Street, Austin, XX 78701" },
    { ...input, opportunityId: 1 },
    { ...input, organizationId: "" },
    { ...input, businessName: "x".repeat(201) },
  ])(
    "rejects ineligible or malformed input without a request",
    async (value) => {
      const fetch = vi.fn();
      await expect(
        lookupNppesOrganizationContacts(value, { fetch }),
      ).rejects.toThrow("PUBLIC_CONTACTS_INPUT_INVALID");
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it("reports upstream errors rather than pretending NO_MATCH", async () => {
    for (const response of [
      Response.json({}, { status: 503 }),
      Response.json({ Errors: [{}] }),
      Response.json({}),
      Response.json({ result_count: 1 }),
      Response.json({ result_count: "0" }),
      Response.json({ result_count: 0, results: null }),
      Response.json({ result_count: 0, Errors: [] }),
    ]) {
      const fetch = vi.fn().mockResolvedValue(response);
      await expect(
        lookupNppesOrganizationContacts(input, { fetch }),
      ).rejects.toThrow("PUBLIC_CONTACTS_UPSTREAM_FAILED");
      expect(fetch).toHaveBeenCalledTimes(1);
    }
  });

  it("accepts an explicit zero count when the upstream omits results", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ result_count: 0 }));
    expect(await lookupNppesOrganizationContacts(input, { fetch })).toEqual({
      state: "NO_MATCH",
      contacts: [],
      contactEvidence: [],
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("aborts a slow upstream after eight seconds without retrying", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener(
            "abort",
            () => reject(new Error("upstream private message")),
            { once: true },
          );
        }),
    );
    const result = lookupNppesOrganizationContacts(input, { fetch });
    const check = expect(result).rejects.toThrow(
      "PUBLIC_CONTACTS_UPSTREAM_FAILED",
    );
    await vi.advanceTimersByTimeAsync(8000);
    await check;
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("public-business-contacts POST", () => {
  let requestNumber = 0;
  function request(
    body: string = JSON.stringify(input),
    headers: Record<string, string> = {},
  ) {
    requestNumber += 1;
    return new Request("https://signflow.test/api/public-business-contacts", {
      method: "POST",
      body,
      headers: {
        origin: "https://signflow.test",
        "content-type": "application/json",
        "x-forwarded-for": `192.0.2.${requestNumber}`,
        ...headers,
      },
    });
  }

  it("allows only same-origin bounded JSON and does not fetch for rejected requests", async () => {
    const { POST } = await import(
      "../../../app/api/public-business-contacts/route"
    );
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect(
      (await POST(request("{}", { origin: "https://other.test" }))).status,
    ).toBe(403);
    expect((await POST(request("x".repeat(8193)))).status).toBe(413);
    expect((await POST(request("{"))).status).toBe(400);
    expect((await POST(request("{}"))).status).toBe(400);
    expect(
      (await POST(request(undefined, { "content-type": "xapplication/json" })))
        .status,
    ).toBe(415);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns public contacts with a trace and hides failed upstream details", async () => {
    const { POST } = await import(
      "../../../app/api/public-business-contacts/route"
    );
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ results: [] })),
    );
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const result = await response.json();
    expect(result.state).toBe("NO_MATCH");
    expect(result).not.toHaveProperty("fallback");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("PRIVATE_UPSTREAM_DETAIL")),
    );
    const failed = await POST(request());
    const error = await failed.json();
    expect(failed.status).toBe(502);
    expect(error.traceId).toEqual(expect.any(String));
    expect(JSON.stringify(error)).not.toContain("PRIVATE_UPSTREAM_DETAIL");
  });

  it("caps each request source at twenty lookups per minute", async () => {
    const { POST } = await import(
      "../../../app/api/public-business-contacts/route"
    );
    const fetch = vi
      .fn()
      .mockImplementation(async () => Response.json({ results: [] }));
    vi.stubGlobal("fetch", fetch);
    for (let count = 0; count < 20; count += 1) {
      expect(
        (await POST(request(undefined, { "x-forwarded-for": "192.0.2.250" })))
          .status,
      ).toBe(200);
    }
    const response = await POST(
      request(undefined, { "x-forwarded-for": "192.0.2.250" }),
    );
    expect(response.status).toBe(429);
    expect(fetch).toHaveBeenCalledTimes(20);
  });
});

it("keeps the same public office separate when linked to different opportunities", async () => {
  const fetch = async () => Response.json({ results: [organization()] });
  const a = await lookupNppesOrganizationContacts(input, { fetch, now: at });
  const b = await lookupNppesOrganizationContacts(
    { ...input, opportunityId: "another-opportunity" },
    { fetch, now: at },
  );
  expect(a.contacts[0]?.id).not.toBe(b.contacts[0]?.id);
});

import type { RawEvidenceRecord } from "@signflow/opportunity-core";
import { describe, expect, it } from "vitest";

import { qualifySignageLead } from "./opportunity-qualification";

function sourceRecord(
  sourceKey: string,
  data: Readonly<Record<string, unknown>> = {},
): RawEvidenceRecord {
  return Object.freeze({
    sourceKey,
    sourceRecordId: "record-1",
    sourceUrl: "https://example.test/record-1",
    observedAt: "2026-09-14T00:00:00.000Z",
    rawHash: "sha256:record-1",
    rawEnvelope: Object.freeze({ record: "one" }),
    responseHeaders: Object.freeze({}),
    licenseDecision: "PUBLIC_DOMAIN",
    data: Object.freeze({ ...data }),
  });
}

describe("signage opportunity qualification", () => {
  it("treats a sign permit as a direct primary opportunity", () => {
    expect(
      qualifySignageLead(
        sourceRecord("austin.sign_banner_permits", {
          permitNumber: "2026-001",
          workType: "Wall sign",
          status: "Internet Pending",
        }),
      ),
    ).toEqual({ role: "PRIMARY", reason: "DIRECT_SIGN_PERMIT" });
  });

  it.each(["Final", "Installed", "Closed", "Expired", "Cancelled"])(
    "excludes a terminal sign permit from the active sales queue: %s",
    (status) => {
      expect(
        qualifySignageLead(
          sourceRecord("austin.sign_banner_permits", {
            permitNumber: "2026-001",
            workType: "Wall sign",
            status,
          }),
        ),
      ).toEqual({ role: "EXCLUDED", reason: "TERMINAL_SIGN_PERMIT" });
    },
  );

  it.each([
    ["Tenant improvement", "Interior finish-out for a new tenant"],
    ["New", "New storefront for a neighborhood market"],
    ["Remodel", "Retail alterations for an existing commercial suite"],
    ["Addition", "Retail shop build-out"],
    ["Renovation", "Restaurant renovation"],
    ["Alteration", "Facade improvements and exterior alterations"],
  ])(
    "treats signage-relevant construction as primary: %s",
    (workClass, description) => {
      expect(
        qualifySignageLead(
          sourceRecord("austin.construction_permits.commercial", {
            workClass,
            description,
          }),
        ),
      ).toEqual({
        role: "PRIMARY",
        reason: "SIGNAGE_RELEVANT_CONSTRUCTION",
      });
    },
  );

  it("treats a sign-permit class found in the commercial feed as a direct sign opportunity", () => {
    expect(
      qualifySignageLead(
        sourceRecord("austin.construction_permits.commercial", {
          permitClass: "Sign Permit",
          workClass: "Wall",
          description: "Install wall sign",
        }),
      ),
    ).toEqual({ role: "PRIMARY", reason: "DIRECT_SIGN_PERMIT" });
  });

  it("uses an explicit commercial finish-out permit class when description is absent", () => {
    expect(
      qualifySignageLead(
        sourceRecord("austin.construction_permits.commercial", {
          permitClass: "C-1001 Commercial Finish Out",
          workClass: "Unknown",
        }),
      ),
    ).toEqual({
      role: "PRIMARY",
      reason: "SIGNAGE_RELEVANT_CONSTRUCTION",
    });
  });

  it("does not promote a generic commercial-remodel class when the actual work is only repair", () => {
    expect(
      qualifySignageLead(
        sourceRecord("austin.construction_permits.commercial", {
          permitClass: "C-1000 Commercial Remodel",
          workClass: "Repair",
        }),
      ),
    ).toEqual({
      role: "EXCLUDED",
      reason: "NON_SIGNAGE_CONSTRUCTION",
    });
  });

  it.each([
    ["Renovation", "Renovate an existing commercial office suite"],
    ["Remodel", "Remodel warehouse administrative offices"],
    ["Alteration", "Replace stair treads in common areas"],
  ])(
    "does not treat generic non-storefront construction as a signage opportunity: %s",
    (workClass, description) => {
      expect(
        qualifySignageLead(
          sourceRecord("austin.construction_permits.commercial", {
            permitTypeCode: "BP",
            permitTypeDescription: "Building Permit",
            permitClass: "C-1000 Commercial Remodel",
            workClass,
            description,
          }),
        ),
      ).toEqual({
        role: "EXCLUDED",
        reason: "NON_SIGNAGE_CONSTRUCTION",
      });
    },
  );

  it("excludes a multifamily unit finish-out without storefront intent", () => {
    expect(
      qualifySignageLead(
        sourceRecord("austin.construction_permits.commercial", {
          permitTypeCode: "BP",
          permitTypeDescription: "Building Permit",
          permitClass: "C-1001 Commercial Finish Out",
          workClass: "Remodel",
          description: "Interior finish-out for multifamily dwelling units",
        }),
      ),
    ).toEqual({
      role: "EXCLUDED",
      reason: "NON_SIGNAGE_CONSTRUCTION",
    });
  });

  it.each(["MP", "EP", "PP"])(
    "excludes a %s child trade permit even when its description looks like a tenant opportunity",
    (permitTypeCode) => {
      expect(
        qualifySignageLead(
          sourceRecord("austin.construction_permits.commercial", {
            permitTypeCode,
            permitTypeDescription: "Trade Permit",
            permitClass: "C-1001 Commercial Finish Out",
            workClass: "Remodel",
            description: "Restaurant tenant improvement and storefront remodel",
          }),
        ),
      ).toEqual({
        role: "EXCLUDED",
        reason: "NON_SIGNAGE_CONSTRUCTION",
      });
    },
  );

  it.each(["Mechanical Permit", "Electrical Permit", "Plumbing Permit"])(
    "excludes an explicitly described %s child permit before considering intent text",
    (permitTypeDescription) => {
      expect(
        qualifySignageLead(
          sourceRecord("austin.construction_permits.commercial", {
            permitTypeCode: "BP",
            permitTypeDescription,
            permitClass: "C-1001 Commercial Finish Out",
            workClass: "Remodel",
            description: "Retail tenant build-out",
          }),
        ),
      ).toEqual({
        role: "EXCLUDED",
        reason: "NON_SIGNAGE_CONSTRUCTION",
      });
    },
  );

  it.each([
    ["Remodel", "Commercial roof replacement only"],
    ["Renovation", "Install rooftop solar panels only"],
    ["Remodel", "Replace plumbing fixtures only"],
  ])(
    "does not let a generic remodel class promote trade-only work: %s",
    (workClass, description) => {
      expect(
        qualifySignageLead(
          sourceRecord("austin.construction_permits.commercial", {
            workClass,
            description,
          }),
        ),
      ).toEqual({
        role: "EXCLUDED",
        reason: "NON_SIGNAGE_CONSTRUCTION",
      });
    },
  );

  it.each([
    ["Plumbing", "Replace plumbing fixtures"],
    ["Roof", "Commercial roof replacement"],
    ["Solar", "Install rooftop solar panels"],
    ["Utilities", "Relocate utility service"],
    ["Mechanical", "Replace HVAC equipment"],
  ])(
    "excludes a trade-only construction permit: %s",
    (workClass, description) => {
      expect(
        qualifySignageLead(
          sourceRecord("austin.construction_permits.commercial", {
            workClass,
            description,
          }),
        ),
      ).toEqual({
        role: "EXCLUDED",
        reason: "NON_SIGNAGE_CONSTRUCTION",
      });
    },
  );

  it("uses a certificate of occupancy only to corroborate another opportunity", () => {
    expect(
      qualifySignageLead(
        sourceRecord("austin.certificates_of_occupancy", {
          workClass: "New",
          description: "New restaurant certificate of occupancy",
        }),
      ),
    ).toEqual({
      role: "CORROBORATING",
      reason: "OCCUPANCY_CORROBORATION_ONLY",
    });
  });

  it.each([
    ["445110", "Retail"],
    ["621210", "Consumer-facing health care"],
    ["713940", "Arts and recreation"],
    ["722515", "Food service"],
    ["811111", "Automotive repair"],
    ["812112", "Personal service"],
  ])("uses a valid target NAICS as corroboration: %s (%s)", (naics, _label) => {
    expect(
      qualifySignageLead(
        sourceRecord("texas.sales_tax_locations.austin", {
          name: "Example storefront",
          firstSaleDate: "2026-09-01",
          naics,
        }),
      ),
    ).toEqual({ role: "CORROBORATING", reason: "TARGET_CONSUMER_NAICS" });
  });

  it.each([
    ["541511", "professional services"],
    ["236220", "construction"],
    ["311811", "manufacturing"],
    ["454110", "electronic shopping and mail-order"],
    ["711510", "independent artists and performers"],
  ])("excludes a non-target NAICS: %s (%s)", (naics, _label) => {
    expect(
      qualifySignageLead(
        sourceRecord("texas.sales_tax_locations.austin", {
          name: "Example business",
          firstSaleDate: "2026-09-01",
          naics,
        }),
      ),
    ).toEqual({ role: "EXCLUDED", reason: "NON_TARGET_NAICS" });
  });

  it.each(["APT 204", "PMB 20036", "TRLR 17", "# 20036"])(
    "excludes a sales-tax registration at a non-storefront address: %s",
    (addressText) => {
      expect(
        qualifySignageLead(
          sourceRecord("texas.sales_tax_locations.austin", {
            name: "Example retailer",
            firstSaleDate: "2026-09-01",
            naics: "445110",
            addressNumber: "123",
            addressText,
          }),
        ),
      ).toEqual({
        role: "EXCLUDED",
        reason: "NON_STOREFRONT_ADDRESS",
      });
    },
  );

  it.each([
    [{ firstSaleDate: "2026-09-01", naics: "722515" }, "missing name"],
    [{ name: "Example cafe", naics: "722515" }, "missing first-sale date"],
    [
      {
        name: "Example cafe",
        firstSaleDate: "not-a-date",
        naics: "722515",
      },
      "invalid first-sale date",
    ],
    [
      {
        name: "Example cafe",
        firstSaleDate: "2026-02-31",
        naics: "722515",
      },
      "impossible first-sale date",
    ],
    [
      { name: "Example cafe", firstSaleDate: "2026-09-01", naics: "72A" },
      "invalid NAICS",
    ],
  ])("excludes an invalid sales-tax location: %s", (data, _label) => {
    expect(
      qualifySignageLead(
        sourceRecord("texas.sales_tax_locations.austin", data),
      ),
    ).toEqual({ role: "EXCLUDED", reason: "INVALID_SOURCE_RECORD" });
  });

  it("excludes an unsupported source instead of inventing a lead policy", () => {
    expect(qualifySignageLead(sourceRecord("unknown.source"))).toEqual({
      role: "EXCLUDED",
      reason: "UNSUPPORTED_SOURCE",
    });
  });
});

import { describe, expect, it, vi } from "vitest";

import type { OpportunityRecord } from "../opportunities/read-model";
import {
  crmImportedProjectInput,
  manualProjectInput,
  submitProjectCreation,
  type ProjectCapabilityInput,
  type ProjectCreationClient,
} from "./project-client";
import {
  convertConfirmedOpportunity,
  opportunityConversionKey,
  opportunityConversionInput,
} from "./opportunity-conversion";

const opportunity: OpportunityRecord = {
  id: "opportunity-41",
  organizationId: "organization-7",
  businessName: "Northstar Dental Group",
  address: "1840 Riverside Drive, Austin, TX 78741",
  signal: "Exterior sign permit",
  signalDate: "2026-09-18T08:00:00.000Z",
  distance: 1.2,
  score: 88,
  bucket: "HOT",
  scorePolicyVersion: "signage-v1",
  scoreBreakdown: null,
  sourceCount: 2,
  assigneeUserId: null,
  nextAction: null,
  nextActionDueAt: null,
  stage: "CONFIRMED",
  version: 4,
  latitude: 30.242,
  longitude: -97.727,
  evidence: [],
};

describe("Opportunity conversion", () => {
  it("uses the v2 intent namespace that can recover legacy v1 conversions", () => {
    expect(opportunityConversionKey(opportunity)).toBe(
      "project-opportunity:v2:organization-7:opportunity-41",
    );
  });

  it("reuses one stable conversion intent across 20 invocations", async () => {
    const createProject = vi.fn<ProjectCreationClient>(async () => ({
      projectId: "project-91",
      replayed: false,
      traceId: "trace-91",
    }));

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        convertConfirmedOpportunity(opportunity, createProject),
      ),
    );

    expect(results).toHaveLength(20);
    expect(createProject).toHaveBeenCalledTimes(20);
    expect(new Set(createProject.mock.calls.map((call) => call[1]))).toEqual(
      new Set([opportunityConversionKey(opportunity)]),
    );
    expect(createProject.mock.calls[0]?.[0]).toMatchObject({
      origin: "OPPORTUNITY_CONVERSION",
      originOpportunityId: "opportunity-41",
      externalImportRef: null,
      client: { name: "Northstar Dental Group" },
      project: { name: "Northstar Dental Group signage" },
      site: {
        addressLine1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postalCode: "78741",
        latitude: 30.242,
        longitude: -97.727,
      },
    });
  });

  it("parses both archived Austin storefront addresses", () => {
    for (const address of [
      "4410 E WILLIAM CANNON DR, Austin, TX 78744",
      "1212 E 7TH ST UNIT 101, Austin, TX 78702",
    ]) {
      expect(
        opportunityConversionInput({ ...opportunity, address }).site,
      ).toMatchObject({
        countryCode: "US",
        region: "TX",
        city: "Austin",
        postalCode: address.slice(-5),
      });
    }
  });

  it("refuses an unconfirmed Opportunity before the creation client", async () => {
    const createProject = vi.fn<ProjectCreationClient>();

    await expect(
      convertConfirmedOpportunity(
        { ...opportunity, stage: "REVIEW" },
        createProject,
      ),
    ).rejects.toMatchObject(
      {
        code: "OPPORTUNITY_NOT_CONFIRMED",
      },
    );
    expect(createProject).not.toHaveBeenCalled();
  });

  it("sends manual, Opportunity and CRM origins through one HTTP client shape", async () => {
    const converted = opportunityConversionInput(opportunity);
    const {
      origin: _origin,
      originOpportunityId: _opportunityId,
      externalImportRef: _externalRef,
      ...capability
    } = converted;
    const fetcher = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () =>
      Response.json(
        { projectId: "project-91", replayed: false, traceId: "trace-91" },
        { status: 201 },
      ),
    );
    const createProject: ProjectCreationClient = (input, key) =>
      submitProjectCreation(input, key, fetcher);

    await Promise.all([
      createProject(
        manualProjectInput(capability as ProjectCapabilityInput),
        "manual-91",
      ),
      convertConfirmedOpportunity(opportunity, createProject),
      createProject(
        crmImportedProjectInput(
          capability as ProjectCapabilityInput,
          "crm:deal:91",
        ),
        "crm-91",
      ),
    ]);

    const inputs = fetcher.mock.calls.map(([, init]) =>
      JSON.parse(String(init?.body)),
    );
    expect(inputs.map((input) => input.origin)).toEqual([
      "MANUAL",
      "OPPORTUNITY_CONVERSION",
      "CRM_IMPORT",
    ]);
    expect(inputs.map((input) => Object.keys(input).sort())).toEqual([
      Object.keys(inputs[0]).sort(),
      Object.keys(inputs[0]).sort(),
      Object.keys(inputs[0]).sort(),
    ]);
  });
});

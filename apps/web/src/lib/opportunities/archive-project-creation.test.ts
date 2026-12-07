import { describe, expect, it, vi } from "vitest";
import { createProjectFromArchive } from "./archive-project-creation";
import { opportunityTestRecord } from "../../../app/opportunities/opportunity.test-fixture";
import { opportunityConversionInput } from "../projects/opportunity-conversion";

describe("archive project creation", () => {
  it("uses actual adopted state, tenant origin and seller-reviewed site instead of restarting confirmation", async () => {
    const record = {
      ...opportunityTestRecord("discovery:2"),
      discovery: { readOnly: true, leadKey: "FIXTURE:LEAD" },
    };
    const input = opportunityConversionInput({
      ...record,
      id: "42",
      address: "1 Main St, Austin, TX 78701",
    });
    const create = vi.fn(async () => ({
      projectId: "23",
      replayed: true,
      traceId: "qa",
    }));
    const review = vi.fn();
    const adopt = vi.fn(async () => ({
      opportunityId: "42",
      businessName: "Fixture",
      stage: "CONFIRMED" as const,
      version: 3,
      replayed: true,
      projectIntentKey: "project-opportunity:v3:7:actor-b:42",
    }));
    await createProjectFromArchive(
      record,
      { ...input, site: { ...input.site, postalCode: "78702" } },
      { create, adopt, review },
    );
    expect(review).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        origin: "OPPORTUNITY_CONVERSION",
        originOpportunityId: "42",
        site: expect.objectContaining({ postalCode: "78702" }),
      }),
      "project-opportunity:v3:7:actor-b:42",
    );
  });
  it("does not create a project when the real adopted record is suppressed", async () => {
    const record = opportunityTestRecord("discovery:2");
    const input = opportunityConversionInput({
      ...record,
      address: "1 Main St, Austin, TX 78701",
    });
    const create = vi.fn();
    await expect(
      createProjectFromArchive(record, input, {
        create,
        adopt: async () => ({
          opportunityId: "42",
          businessName: "Fixture",
          stage: "SUPPRESSED",
          version: 4,
          replayed: true,
          projectIntentKey: "project-opportunity:v3:7:actor-b:42",
        }),
        review: vi.fn(),
      }),
    ).rejects.toMatchObject({ code: "OPPORTUNITY_NOT_CONFIRMED" });
    expect(create).not.toHaveBeenCalled();
  });
});

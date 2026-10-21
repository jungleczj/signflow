import { describe, expect, it } from "vitest";

import { opportunityApiErrorDetail } from "./opportunity-api-error";

describe("opportunityApiErrorDetail", () => {
  it("keeps stable server codes and resource names visible for an actionable retry", () => {
    expect(
      opportunityApiErrorDetail({
        code: "OPPORTUNITY_QUERY_FAILED",
        resource: "opportunity_workspace_page",
      }),
    ).toBe("OPPORTUNITY_QUERY_FAILED · opportunity_workspace_page");
  });

  it("does not render untrusted free-form fields", () => {
    expect(opportunityApiErrorDetail({ message: "raw database details" })).toBeNull();
  });
});

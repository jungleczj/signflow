import { describe, expect, it } from "vitest";

import { shouldStartOpportunityPreview } from "./preview-session";

describe("Opportunity preview session detection", () => {
  it("starts preview without a Supabase auth cookie", () => {
    expect(shouldStartOpportunityPreview([])).toBe(true);
  });

  it("defers to the protected API when a Supabase auth cookie exists", () => {
    expect(
      shouldStartOpportunityPreview([
        { name: "sb-cqgahycxekkmjgowwldo-auth-token.0", value: "opaque" },
      ]),
    ).toBe(false);
  });

  it("ignores unrelated cookies", () => {
    expect(
      shouldStartOpportunityPreview([{ name: "theme", value: "warm" }]),
    ).toBe(true);
  });
});

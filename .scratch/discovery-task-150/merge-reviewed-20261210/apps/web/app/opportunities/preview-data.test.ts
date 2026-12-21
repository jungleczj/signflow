import { describe, expect, it } from "vitest";

import {
  classifyOpportunityAccessResponse,
} from "./preview-data";

describe("Opportunity read-only preview", () => {
  it("enters preview only for an explicitly unauthenticated response", () => {
    expect(
      classifyOpportunityAccessResponse(401, "AUTHENTICATION_REQUIRED"),
    ).toBe("PREVIEW");
    expect(classifyOpportunityAccessResponse(403, "ACCESS_DENIED")).toBe(
      "PERMISSION_DENIED",
    );
    expect(classifyOpportunityAccessResponse(401, "ACCESS_DENIED")).toBe(
      "PERMISSION_DENIED",
    );
  });
});

import { describe, expect, it } from "vitest";

import * as api from "./index";

describe("Phase 1 public API", () => {
  it("does not expose project creation or autonomous outreach capabilities", () => {
    expect(api).not.toHaveProperty("createProject");
    expect(api).not.toHaveProperty("sendEmail");
    expect(api).not.toHaveProperty("sendSms");
    expect(api).not.toHaveProperty("autoMergeOpportunity");
  });
});

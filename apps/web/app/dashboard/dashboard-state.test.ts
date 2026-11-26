import { describe, expect, it } from "vitest";

import { dashboardAccessFromProjectResponse, initialDashboardAccess } from "./dashboard-state";

describe("dashboard workspace access", () => {
  it("does not ask a signed-in user to sign in while membership is pending", () => {
    expect(initialDashboardAccess("SESSION_PENDING")).toBe("PENDING");
  });

  it("uses the protected project API to confirm active membership", () => {
    expect(dashboardAccessFromProjectResponse(200, { projects: [] })).toBe("MEMBER");
    expect(dashboardAccessFromProjectResponse(200, { projects: null })).toBe("ERROR");
  });

  it("distinguishes no session, no workspace, and API errors", () => {
    expect(dashboardAccessFromProjectResponse(401, {})).toBe("PUBLIC");
    expect(dashboardAccessFromProjectResponse(403, {})).toBe("NO_WORKSPACE");
    expect(dashboardAccessFromProjectResponse(502, {})).toBe("ERROR");
  });
});

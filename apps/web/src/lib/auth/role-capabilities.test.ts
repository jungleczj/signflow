import { describe, expect, it } from "vitest";

import {
  capabilitiesForRole,
  displayRole,
  isOrganizationRole,
  ORGANIZATION_ROLES,
  type OrganizationRole,
} from "./role-capabilities";

const MANAGER_ONLY = ["manageMembers", "manageOrganization"] as const;
const BUSINESS = ["createProjects", "reviewOpportunities", "viewProjects"] as const;

describe("role capabilities", () => {
  it("owner and admin can manage the workspace and generate mockups", () => {
    for (const role of ["owner", "admin"] as const) {
      const c = capabilitiesForRole(role);
      for (const key of MANAGER_ONLY) expect(c[key], `${role}.${key}`).toBe(true);
      expect(c.generateMockups, `${role}.generateMockups`).toBe(true);
      for (const key of BUSINESS) expect(c[key], `${role}.${key}`).toBe(true);
    }
  });

  it("only the owner can manage billing", () => {
    expect(capabilitiesForRole("owner").manageBilling).toBe(true);
    for (const role of ["admin", "sales", "estimator", "designer", "surveyor", "viewer"] as const) {
      expect(capabilitiesForRole(role).manageBilling, `${role}.manageBilling`).toBe(false);
    }
  });

  it("business roles can generate mockups but cannot manage the workspace", () => {
    for (const role of ["sales", "estimator", "designer", "surveyor"] as const) {
      const c = capabilitiesForRole(role);
      for (const key of MANAGER_ONLY) expect(c[key], `${role}.${key}`).toBe(false);
      expect(c.generateMockups, `${role}.generateMockups`).toBe(true);
      for (const key of BUSINESS) expect(c[key], `${role}.${key}`).toBe(true);
    }
  });

  it("viewer can use active-member features but cannot generate mockups or manage", () => {
    // Server RPCs for projects/opportunities only require an active membership,
    // so viewers keep those. Mockup generation and management exclude viewers.
    const c = capabilitiesForRole("viewer");
    for (const key of MANAGER_ONLY) expect(c[key]).toBe(false);
    expect(c.generateMockups).toBe(false);
    expect(c.createProjects).toBe(true);
    expect(c.reviewOpportunities).toBe(true);
    expect(c.viewProjects).toBe(true);
  });

  it("falls back to least privilege for unknown or missing roles", () => {
    for (const bad of [null, undefined, "", "superuser", "OWNER", 42]) {
      expect(capabilitiesForRole(bad)).toEqual(capabilitiesForRole("viewer"));
    }
  });

  it("recognizes exactly the seven canonical roles", () => {
    for (const role of ORGANIZATION_ROLES) expect(isOrganizationRole(role)).toBe(true);
    expect(isOrganizationRole("ownerx")).toBe(false);
    expect(isOrganizationRole(null)).toBe(false);
  });

  it("formats display labels", () => {
    expect(displayRole("estimator")).toBe("Estimator");
    expect(displayRole(null)).toBe("Member");
  });

  it("covers every capability key for every role", () => {
    const roles: readonly OrganizationRole[] = ORGANIZATION_ROLES;
    for (const role of roles) {
      const c = capabilitiesForRole(role);
      expect(Object.keys(c).sort()).toEqual([
        "createProjects",
        "generateMockups",
        "manageBilling",
        "manageMembers",
        "manageOrganization",
        "reviewOpportunities",
        "viewProjects",
      ]);
    }
  });
});

import { describe, expect, it } from "vitest";

import {
  normalizeProjectPage,
  normalizeProjectWorkspace,
  ProjectProjectionInvalidError,
} from "./project-read-model";

const summary = {
  id: "41",
  organization_id: "7",
  client_id: "12",
  client_name: "Northstar Dental Group",
  name: "Riverside signs",
  notes: "",
  origin: "MANUAL",
  current_milestone: "details_complete",
  address_line_1: "1840 Riverside Drive",
  city: "Austin",
  region: "TX",
  postal_code: "78741",
  latitude: 30.242,
  longitude: -97.727,
  sign_count: 1,
  map_count: 1,
  latest_event: {
    milestone: "details_complete",
    occurred_at: "2026-09-18T08:00:00.000Z",
  },
  version: 1,
  created_at: "2026-09-18T08:00:00.000Z",
  updated_at: "2026-09-18T08:00:00.000Z",
};

const workspace = {
  project: {
    id: "41",
    organization_id: "7",
    client_id: "12",
    client_name: "Northstar Dental Group",
    name: "Riverside signs",
    notes: "",
    origin: "MANUAL",
    external_import_ref: null,
    current_milestone: "details_complete",
    version: 1,
    created_at: "2026-09-18T08:00:00.000Z",
    updated_at: "2026-09-18T08:00:00.000Z",
  },
  sites: [{ id: "1", organization_id: "7" }],
  contacts: [{ id: "2", organization_id: "7" }],
  surveyors: [{ id: "3", organization_id: "7" }],
  maps: [{ id: "4", organization_id: "7" }],
  signs: [
    {
      id: "5",
      organization_id: "7",
      placements: [{ id: "6", organization_id: "7" }],
    },
  ],
  opportunity_links: [{ id: "7", organization_id: "7" }],
  stage_events: [{ id: "8", organization_id: "7" }],
};

describe("Project read projections", () => {
  it("normalizes a tenant-scoped keyset page", () => {
    expect(
      normalizeProjectPage("7", {
        projects: [summary],
        next_cursor: { updatedAt: summary.updated_at, id: "41" },
      }),
    ).toMatchObject({
      projects: [{ id: "41", organizationId: "7", clientName: "Northstar Dental Group" }],
      nextCursor: { updatedAt: summary.updated_at, id: "41" },
    });
  });

  it("normalizes one complete Project workspace", () => {
    expect(normalizeProjectWorkspace("7", workspace)).toMatchObject({
      project: { id: "41", organizationId: "7" },
      signs: [{ id: "5", placements: [{ id: "6" }] }],
    });
  });

  it.each([
    ["sites", { ...workspace, sites: [{ id: "1", organization_id: "8" }] }],
    [
      "placements",
      {
        ...workspace,
        signs: [
          {
            ...workspace.signs[0],
            placements: [{ id: "6", organization_id: "8" }],
          },
        ],
      },
    ],
  ])("fails closed on a cross-tenant %s row", (_label, value) => {
    expect(() => normalizeProjectWorkspace("7", value)).toThrow(
      ProjectProjectionInvalidError,
    );
  });
});

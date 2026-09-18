import type { CreateProjectCommand } from "@signflow/workflow-core";
import { describe, expect, it, vi } from "vitest";

import {
  createSupabaseProjectPort,
  ProjectDatabaseError,
} from "./supabase-project-port";

const command: CreateProjectCommand = {
  organizationId: "7",
  actorUserId: "user-a",
  idempotencyKey: "create-01",
  traceId: "trace-01",
  origin: "MANUAL",
  originOpportunityId: null,
  externalImportRef: null,
  verticalKey: "SIGNAGE",
  client: { name: "Northstar" },
  project: { name: "Riverside", notes: "" },
  site: {
    addressLine1: "1840 Riverside Drive",
    city: "Austin",
    region: "TX",
    postalCode: "78741",
    countryCode: "US",
    latitude: null,
    longitude: null,
  },
  contacts: [],
  maps: [],
  verticalPayload: { surveyorUserIds: [], signs: [] },
};

describe("Supabase Project port", () => {
  it("calls only create_project with a server-generated command hash", async () => {
    const rpc = vi.fn(async () => ({
      data: [{ project_id: 41, replayed: false }],
      error: null,
    }));
    const port = createSupabaseProjectPort({ rpc }, {
      hashCommand: async () => "hash-01",
    });

    await expect(port.createAtomically(command)).resolves.toEqual({
      status: "CREATED",
      projectId: "41",
    });
    expect(rpc).toHaveBeenCalledOnce();
    expect(rpc).toHaveBeenCalledWith("create_project", {
      p_command: { ...command, commandHash: "hash-01" },
    });
  });

  it("maps an identical database replay to REPLAYED", async () => {
    const port = createSupabaseProjectPort({
      rpc: async () => ({
        data: [{ project_id: "41", replayed: true }],
        error: null,
      }),
    });
    await expect(port.createAtomically(command)).resolves.toEqual({
      status: "REPLAYED",
      projectId: "41",
    });
  });

  it.each([
    ["IDEMPOTENCY_CONFLICT", "IDEMPOTENCY_CONFLICT"],
    ["OPPORTUNITY_NOT_CONFIRMED", "OPPORTUNITY_NOT_CONFIRMED"],
  ] as const)("maps the known database error %s", async (message, reason) => {
    const port = createSupabaseProjectPort({
      rpc: async () => ({ data: null, error: { message, code: "P0001" } }),
    });
    await expect(port.createAtomically(command)).resolves.toEqual({
      status: "REJECTED",
      reason,
    });
  });

  it("rejects malformed successful results", async () => {
    const port = createSupabaseProjectPort({
      rpc: async () => ({ data: [{ project_id: null }], error: null }),
    });
    await expect(port.createAtomically(command)).rejects.toThrow(ProjectDatabaseError);
  });

  it("loads list and detail only through approved projection RPCs", async () => {
    const rpc = vi.fn(async (name: string) => {
      if (name === "projects_page") {
        return { data: [{ projects: [], next_cursor: null }], error: null };
      }
      return {
        data: { project: { id: "41", organization_id: "7" } },
        error: null,
      };
    });
    const port = createSupabaseProjectPort({ rpc });

    await port.listProjects("user-a", 50, null);
    await port.loadProject("user-a", "41");

    expect(rpc.mock.calls.map(([name]) => name)).toEqual([
      "projects_page",
      "project_workspace",
    ]);
  });

  it("returns the persisted audit envelope for Opportunity link replays", async () => {
    const occurredAt = "2026-09-18T08:30:00.000Z";
    const rpc = vi.fn(async () => ({
      data: [{
        project_id: 41,
        opportunity_id: 9,
        resulting_version: 4,
        replayed: true,
        actor_user_id: "user-a",
        occurred_at: occurredAt,
        before_state: { opportunityId: "9", linked: false },
        after_state: { opportunityId: "9", linked: true },
      }],
      error: null,
    }));
    const port = createSupabaseProjectPort({ rpc });

    await expect(port.linkOpportunity({
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      opportunityId: "9",
      expectedVersion: 3,
      idempotencyKey: "link-01",
      commandHash: "hash-01",
      traceId: "trace-01",
    })).resolves.toEqual({
      projectId: "41",
      opportunityId: "9",
      resultingVersion: 4,
      replayed: true,
      audit: {
        actorUserId: "user-a",
        occurredAt,
        before: { opportunityId: "9", linked: false },
        after: { opportunityId: "9", linked: true },
      },
    });
  });
});

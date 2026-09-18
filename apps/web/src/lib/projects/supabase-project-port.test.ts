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
});

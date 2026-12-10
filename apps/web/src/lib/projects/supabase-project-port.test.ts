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

  it("keeps the idempotency hash stable when only the request trace changes", async () => {
    const rpc = vi.fn(
      async (
        _name: string,
        _args: Readonly<Record<string, unknown>>,
      ) => ({
        data: [{ project_id: 41, replayed: rpc.mock.calls.length > 1 }],
        error: null,
      }),
    );
    const port = createSupabaseProjectPort({ rpc });

    await port.createAtomically(command);
    await port.createAtomically({ ...command, traceId: "trace-02" });

    const firstCommand = rpc.mock.calls[0]?.[1]?.p_command as
      | Record<string, unknown>
      | undefined;
    const secondCommand = rpc.mock.calls[1]?.[1]?.p_command as
      | Record<string, unknown>
      | undefined;
    expect(firstCommand?.traceId).toBe("trace-01");
    expect(secondCommand?.traceId).toBe("trace-02");
    expect(secondCommand?.commandHash).toBe(firstCommand?.commandHash);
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

  it("preserves only the stable database code when create_project fails", async () => {
    const port = createSupabaseProjectPort({
      rpc: async () => ({
        data: null,
        error: { message: "sensitive database details", code: "23503" },
      }),
    });

    await expect(port.createAtomically(command)).rejects.toMatchObject({
      name: "ProjectDatabaseError",
      resource: "create_project",
      databaseCode: "23503",
      message: "Project database operation failed: create_project.",
    });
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

  it("persists workflow artifacts through the approved RPC", async () => {
    const rpc = vi.fn(async () => ({
      data: [{
        project_id: 41,
        resulting_version: 2,
        milestone: "survey_complete",
        replayed: false,
        event_id: 81,
      }],
      error: null,
    }));
    const port = createSupabaseProjectPort({ rpc });

    await expect(port.advanceWorkflow?.({
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      expectedVersion: 1,
      action: "SAVE_SURVEY",
      payload: {
        measurementReference: "Storefront width 24 ft",
        conditions: "Brick facade",
      },
      idempotencyKey: "survey-01",
      commandHash: "hash-01",
      traceId: "trace-01",
    })).resolves.toEqual({
      projectId: "41",
      resultingVersion: 2,
      milestone: "survey_complete",
      eventId: "81",
      replayed: false,
    });
    expect(rpc).toHaveBeenCalledWith("advance_project_workflow", {
      p_project_id: "41",
      p_expected_version: 1,
      p_action: "SAVE_SURVEY",
      p_payload: {
        measurementReference: "Storefront width 24 ft",
        conditions: "Brick facade",
      },
      p_idempotency_key: "survey-01",
      p_command_hash: "hash-01",
      p_trace_id: "trace-01",
    });
  });

  it("adds a Sign and its map placement through one versioned idempotent RPC", async () => {
    const rpc = vi.fn(async () => ({
      data: [{
        project_id: 41,
        sign_id: 91,
        resulting_version: 4,
        replayed: false,
      }],
      error: null,
    }));
    const port = createSupabaseProjectPort({ rpc });

    const mapSignCommand = {
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      expectedVersion: 3,
      name: "Front channel letters",
      color: "#C65A11",
      pinShape: "WALL",
      border: true,
      pinLabel: "A",
      placement: {
        mapId: "12",
        x: 0.375,
        y: 0.625,
      },
      idempotencyKey: "add-sign-01",
      commandHash: "hash-01",
      traceId: "trace-01",
    } as const;
    await expect(port.addSign?.(mapSignCommand)).resolves.toEqual({
      projectId: "41",
      signId: "91",
      resultingVersion: 4,
      replayed: false,
    });
    expect(rpc).toHaveBeenCalledWith("add_project_sign_with_placement", {
      p_project_id: "41",
      p_expected_version: 3,
      p_name: "Front channel letters",
      p_color: "#C65A11",
      p_pin_shape: "WALL",
      p_border: true,
      p_pin_label: "A",
      p_map_id: "12",
      p_x: 0.375,
      p_y: 0.625,
      p_idempotency_key: "add-sign-01",
      p_command_hash: "hash-01",
      p_trace_id: "trace-01",
    });
  });

  it("updates Project Details through the atomic RPC", async () => {
    const rpc = vi.fn(async () => ({
      data: [{ project_id: 41, resulting_version: 4, replayed: false }],
      error: null,
    }));
    const port = createSupabaseProjectPort({ rpc });
    const payload = {
      clientName: "Northstar",
      site: {
        addressLine1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postalCode: "78741",
        countryCode: "US" as const,
        latitude: null,
        longitude: null,
      },
      contacts: [],
      surveyorUserIds: ["058f801f-9fb7-43c8-ae7f-e9eef2902afb"],
      notes: "Updated",
    };

    await expect(port.updateDetails?.({
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      expectedVersion: 3,
      ...payload,
      idempotencyKey: "details-01",
      commandHash: "hash-01",
      traceId: "trace-01",
    })).resolves.toEqual({
      projectId: "41",
      resultingVersion: 4,
      replayed: false,
    });
    expect(rpc).toHaveBeenCalledWith("update_project_details", {
      p_project_id: "41",
      p_expected_version: 3,
      p_payload: payload,
      p_idempotency_key: "details-01",
      p_command_hash: "hash-01",
      p_trace_id: "trace-01",
    });
  });

  it("upserts one Sign placement through the versioned idempotent RPC", async () => {
    const rpc = vi.fn(async () => ({
      data: [{
        project_id: 41,
        sign_id: 91,
        map_id: 12,
        resulting_version: 5,
        replayed: false,
      }],
      error: null,
    }));
    const port = createSupabaseProjectPort({ rpc });

    await expect(port.upsertSignPlacement?.({
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      signId: "91",
      mapId: "12",
      expectedVersion: 4,
      x: 0.25,
      y: 0.75,
      idempotencyKey: "move-sign-01",
      commandHash: "hash-02",
      traceId: "trace-02",
    })).resolves.toEqual({
      projectId: "41",
      signId: "91",
      mapId: "12",
      resultingVersion: 5,
      replayed: false,
    });
    expect(rpc).toHaveBeenCalledWith("upsert_project_sign_placement", {
      p_project_id: "41",
      p_sign_id: "91",
      p_map_id: "12",
      p_expected_version: 4,
      p_x: 0.25,
      p_y: 0.75,
      p_idempotency_key: "move-sign-01",
      p_command_hash: "hash-02",
      p_trace_id: "trace-02",
    });
  });

  it("updates and deletes a Sign through tenant-derived versioned RPCs", async () => {
    const rpc = vi.fn(async (name: string) => ({
      data: [{
        project_id: 41,
        sign_id: 91,
        resulting_version: name === "update_project_sign" ? 5 : 6,
        replayed: false,
      }],
      error: null,
    }));
    const port = createSupabaseProjectPort({ rpc });

    await expect(port.updateSign?.({
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      signId: "91",
      expectedVersion: 4,
      name: "North entry",
      color: "#3B82F6",
      pinShape: "DIAMOND",
      border: false,
      pinLabel: "S2",
      idempotencyKey: "update-sign-01",
      commandHash: "hash-03",
      traceId: "trace-03",
    })).resolves.toMatchObject({ resultingVersion: 5 });
    expect(rpc).toHaveBeenCalledWith("update_project_sign", {
      p_project_id: "41",
      p_sign_id: "91",
      p_expected_version: 4,
      p_name: "North entry",
      p_color: "#3B82F6",
      p_pin_shape: "DIAMOND",
      p_border: false,
      p_pin_label: "S2",
      p_idempotency_key: "update-sign-01",
      p_command_hash: "hash-03",
      p_trace_id: "trace-03",
    });

    await expect(port.deleteSign?.({
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      signId: "91",
      expectedVersion: 5,
      idempotencyKey: "delete-sign-01",
      commandHash: "hash-04",
      traceId: "trace-04",
    })).resolves.toMatchObject({ resultingVersion: 6 });
    expect(rpc).toHaveBeenCalledWith("delete_project_sign", {
      p_project_id: "41",
      p_sign_id: "91",
      p_expected_version: 5,
      p_idempotency_key: "delete-sign-01",
      p_command_hash: "hash-04",
      p_trace_id: "trace-04",
    });
  });
});

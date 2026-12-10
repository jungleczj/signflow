import type {
  CreateProjectCommand,
  CreateProjectResult,
  ProjectCreationPort,
  ProjectOpportunityLinkResult,
} from "@signflow/workflow-core";
import { describe, expect, it, vi } from "vitest";

import {
  handleCreateProject,
  handleProjectDetail,
  handleProjectList,
  handleProjectOpportunityLink,
  handleAddProjectSign,
  handleDeleteProjectSign,
  handleUpdateProjectSign,
  handleUpsertProjectSignPlacement,
  handleUpdateProjectDetails,
  handleProjectWorkflowAction,
  type ProjectHttpDependencies,
} from "./project-http";
import { ProjectDatabaseError } from "./supabase-project-port";

const userInput = {
  origin: "MANUAL",
  originOpportunityId: null,
  externalImportRef: null,
  client: { name: "Northstar Dental Group" },
  project: { name: "Riverside signs", notes: "" },
  site: {
    addressLine1: "1840 Riverside Drive",
    city: "Austin",
    region: "TX",
    postalCode: "78741",
    countryCode: "US",
    latitude: 30.242,
    longitude: -97.727,
  },
  contacts: [],
  maps: [
    {
      clientMapId: "satellite",
      type: "SATELLITE",
      label: "Satellite map",
      assetHash: null,
    },
  ],
  verticalPayload: {
    surveyorUserIds: [],
    signs: [
      {
        clientSignId: "sign-a",
        name: "Monument sign",
        color: "#C65A11",
        pinShape: "MONUMENT",
        border: true,
        pinLabel: "A",
        placements: [{ clientMapId: "satellite", x: 0.4, y: 0.6 }],
      },
    ],
  },
} as const;

function request(
  body: unknown = userInput,
  idempotencyKey: string | null = "project-create-01",
): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (idempotencyKey !== null) headers.set("idempotency-key", idempotencyKey);
  return new Request("https://signflow.test/api/projects", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function dependencies(
  result: CreateProjectResult = { status: "CREATED", projectId: "41" },
): ProjectHttpDependencies & { commands: CreateProjectCommand[] } {
  const commands: CreateProjectCommand[] = [];
  const projectCreationPort: ProjectCreationPort = {
    async createAtomically(command) {
      commands.push(command);
      return result;
    },
  };
  return {
    commands,
    verifiedActorUserId: async () => "user-a",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "user-a",
      role: "owner",
    }),
    projectCreationPort,
    traceId: () => "trace-project-create",
  };
}

function linkResult(linked = true): ProjectOpportunityLinkResult {
  return {
    projectId: "41",
    opportunityId: "9",
    resultingVersion: 2,
    replayed: false,
    audit: {
      actorUserId: "user-a",
      occurredAt: "2026-09-18T08:30:00.000Z",
      before: { opportunityId: "9", linked: !linked },
      after: { opportunityId: "9", linked },
    },
  };
}

describe("handleCreateProject", () => {
  it("returns 401 with the same trace id when no verified actor exists", async () => {
    const deps = dependencies();
    deps.verifiedActorUserId = async () => null;

    const response = await handleCreateProject(request(), deps);

    expect(response.status).toBe(401);
    expect(response.headers.get("x-trace-id")).toBe("trace-project-create");
    expect(await response.json()).toEqual({
      code: "AUTHENTICATION_REQUIRED",
      traceId: "trace-project-create",
    });
  });

  it("returns 403 for an inactive membership", async () => {
    const deps = dependencies();
    deps.findActiveMembership = async () => null;

    const response = await handleCreateProject(request(), deps);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "PROJECT_ACCESS_DENIED",
      traceId: "trace-project-create",
    });
  });

  it("returns 403 PROJECT_QUOTA_EXCEEDED when the quota gate denies", async () => {
    const deps = dependencies();
    deps.checkQuota = async () => false;

    const response = await handleCreateProject(request(), deps);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "PROJECT_QUOTA_EXCEEDED",
      traceId: "trace-project-create",
    });
    expect(deps.commands).toHaveLength(0);
  });

  it("fails open when the quota gate throws (billing outage)", async () => {
    const deps = dependencies();
    deps.checkQuota = async () => {
      throw new Error("BILLING_DOWN");
    };

    const response = await handleCreateProject(request(), deps);

    expect(response.status).toBe(201);
    expect(deps.commands).toHaveLength(1);
  });

  it.each([
    [null, "IDEMPOTENCY_KEY_REQUIRED"],
    ["x".repeat(201), "IDEMPOTENCY_KEY_INVALID"],
  ])("rejects an invalid idempotency key", async (key, code) => {
    const response = await handleCreateProject(request(userInput, key), dependencies());
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code });
  });

  it("rejects browser-owned identity and vertical fields", async () => {
    const deps = dependencies();
    const response = await handleCreateProject(
      request({ ...userInput, organizationId: "other", verticalKey: "OTHER" }),
      deps,
    );

    expect(response.status).toBe(400);
    expect(deps.commands).toEqual([]);
    expect(await response.json()).toMatchObject({
      code: "PROJECT_BODY_INVALID",
    });
  });

  it("rejects duplicate map ids before the command port", async () => {
    const deps = dependencies();
    const response = await handleCreateProject(
      request({ ...userInput, maps: [userInput.maps[0], userInput.maps[0]] }),
      deps,
    );

    expect(response.status).toBe(400);
    expect(deps.commands).toEqual([]);
  });

  it("rejects an imported map until a private asset hash exists", async () => {
    const deps = dependencies();
    const response = await handleCreateProject(
      request({
        ...userInput,
        maps: [
          ...userInput.maps,
          {
            clientMapId: "floor-plan",
            type: "FLOOR_PLAN",
            label: "Lobby floor plan",
            assetHash: null,
          },
        ],
      }),
      deps,
    );

    expect(response.status).toBe(400);
    expect(deps.commands).toEqual([]);
  });

  it("derives tenant, actor, trace and vertical fields on the server", async () => {
    const deps = dependencies();
    const response = await handleCreateProject(request(), deps);

    expect(response.status).toBe(201);
    expect(deps.commands).toHaveLength(1);
    expect(deps.commands[0]).toMatchObject({
      organizationId: "7",
      actorUserId: "user-a",
      idempotencyKey: "project-create-01",
      traceId: "trace-project-create",
      verticalKey: "SIGNAGE",
      project: { notes: "" },
    });
    expect(await response.json()).toEqual({
      projectId: "41",
      replayed: false,
      traceId: "trace-project-create",
    });
  });

  it("defaults omitted optional Project notes to an empty string", async () => {
    const deps = dependencies();
    const { notes: _notes, ...projectWithoutNotes } = userInput.project;
    const response = await handleCreateProject(
      request({ ...userInput, project: projectWithoutNotes }),
      deps,
    );

    expect(response.status).toBe(201);
    expect(deps.commands[0]?.project.notes).toBe("");
  });

  it("returns 200 and the same id for an idempotent replay", async () => {
    const response = await handleCreateProject(
      request(),
      dependencies({ status: "REPLAYED", projectId: "41" }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ projectId: "41", replayed: true });
  });

  it("maps an idempotency conflict to 409", async () => {
    const response = await handleCreateProject(
      request(),
      dependencies({ status: "REJECTED", reason: "IDEMPOTENCY_CONFLICT" }),
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "IDEMPOTENCY_CONFLICT",
      traceId: "trace-project-create",
    });
  });

  it("returns a stable unexpected failure with a trace id", async () => {
    const deps = dependencies();
    deps.projectCreationPort.createAtomically = async () => {
      throw new Error("database unavailable");
    };

    const response = await handleCreateProject(request(), deps);

    expect(response.status).toBe(500);
    expect(response.headers.get("x-trace-id")).toBe("trace-project-create");
    expect(await response.json()).toEqual({
      code: "PROJECT_CREATE_UNEXPECTED",
      traceId: "trace-project-create",
    });
  });

  it("returns an actionable stable code for a database constraint failure", async () => {
    const deps = dependencies();
    deps.projectCreationPort.createAtomically = async () => {
      throw new ProjectDatabaseError("create_project", "23503");
    };

    const response = await handleCreateProject(request(), deps);

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      code: "PROJECT_DATABASE_CONSTRAINT",
      resource: "create_project",
      databaseCode: "23503",
      traceId: "trace-project-create",
    });
  });
});

describe("handleUpdateProjectDetails", () => {
  const detailBody = {
    expectedVersion: 3,
    clientName: "Northstar Dental Group",
    site: {
      addressLine1: "1840 Riverside Drive",
      city: "Austin",
      region: "TX",
      postalCode: "78741",
      countryCode: "US",
      latitude: 30.2412,
      longitude: -97.7255,
    },
    contacts: [{
      id: "7",
      name: "Jordan Lee",
      email: "jordan@example.test",
      phone: "(512) 555-0100",
      role: "PRIMARY",
    }],
    surveyorUserIds: ["058f801f-9fb7-43c8-ae7f-e9eef2902afb"],
    notes: "Replace the monument face.",
  } as const;

  function detailRequest(body: unknown = detailBody, key: string | null = "project-details:41:3:attempt-a") {
    const headers = new Headers({ "content-type": "application/json" });
    if (key) headers.set("idempotency-key", key);
    return new Request("https://signflow.test/api/projects/41", {
      method: "PATCH",
      headers,
      body: JSON.stringify(body),
    });
  }

  function detailDependencies(updateDetails = vi.fn(async () => ({
    projectId: "41",
    resultingVersion: 4,
    replayed: false,
  }))) {
    const deps = dependencies();
    deps.hashCommand = async () => "details-hash";
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      updateDetails,
    };
    return { deps, updateDetails };
  }

  it("constructs a tenant- and actor-bound update command", async () => {
    const { deps, updateDetails } = detailDependencies();
    const response = await handleUpdateProjectDetails(detailRequest(), "41", deps);

    expect(response.status).toBe(200);
    expect(updateDetails).toHaveBeenCalledWith({
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      ...detailBody,
      idempotencyKey: "project-details:41:3:attempt-a",
      commandHash: "details-hash",
      traceId: "trace-project-create",
    });
  });

  it.each([
    [{ ...detailBody, organizationId: "8" }],
    [{ ...detailBody, clientName: " " }],
    [{ ...detailBody, site: { ...detailBody.site, countryCode: "CR" } }],
    [{ ...detailBody, contacts: [{ ...detailBody.contacts[0], email: "invalid" }] }],
    [{ ...detailBody, surveyorUserIds: ["058f801f-9fb7-43c8-ae7f-e9eef2902afb", "058f801f-9fb7-43c8-ae7f-e9eef2902afb"] }],
  ])("rejects invalid or browser-owned fields", async (body) => {
    const { deps, updateDetails } = detailDependencies();
    const response = await handleUpdateProjectDetails(detailRequest(body), "41", deps);

    expect(response.status).toBe(400);
    expect(updateDetails).not.toHaveBeenCalled();
  });

  it("maps a stale Project version to conflict", async () => {
    const { deps } = detailDependencies(vi.fn(async () => {
      throw new ProjectDatabaseError("update_project_details", "40001", "PROJECT_VERSION_CONFLICT");
    }));
    const response = await handleUpdateProjectDetails(detailRequest(), "41", deps);

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      code: "PROJECT_VERSION_CONFLICT",
    });
  });
});

describe("Project read and link boundaries", () => {
  it("returns a normalized tenant Project page", async () => {
    const deps = dependencies();
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
    };

    const response = await handleProjectList(
      new Request("https://signflow.test/api/projects?limit=50"),
      deps,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ projects: [], nextCursor: null });
  });

  it("does not reveal a cross-tenant Project detail", async () => {
    const deps = dependencies();
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => ({
        project: { id: "41", organization_id: "8" },
        sites: [],
        contacts: [],
        surveyors: [],
        maps: [],
        signs: [],
        opportunity_links: [],
        stage_events: [],
      }),
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
    };

    const response = await handleProjectDetail(
      new Request("https://signflow.test/api/projects/41"),
      "41",
      deps,
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "PROJECT_NOT_FOUND" });
  });

  it("links an Opportunity with optimistic versioning and a server hash", async () => {
    const calls: unknown[] = [];
    const deps = dependencies();
    deps.hashCommand = async () => "link-hash";
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async (input) => {
        calls.push(input);
        return linkResult();
      },
      unlinkOpportunity: async () => linkResult(false),
    };
    const response = await handleProjectOpportunityLink(
      new Request("https://signflow.test/api/projects/41/opportunities", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "link-01",
        },
        body: JSON.stringify({ opportunityId: "9", expectedVersion: 1 }),
      }),
      "41",
      "link",
      deps,
    );

    expect(response.status).toBe(200);
    expect(calls).toEqual([
      {
        projectId: "41",
        opportunityId: "9",
        expectedVersion: 1,
        organizationId: "7",
        actorUserId: "user-a",
        idempotencyKey: "link-01",
        commandHash: "link-hash",
        traceId: "trace-project-create",
      },
    ]);
  });

  it("persists a validated Survey artifact through the workflow port", async () => {
    const calls: unknown[] = [];
    const deps = dependencies();
    deps.hashCommand = async () => "workflow-hash";
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      advanceWorkflow: async (input) => {
        calls.push(input);
        return {
          projectId: "41",
          resultingVersion: 2,
          milestone: "survey_complete",
          eventId: "81",
          replayed: false,
        };
      },
    };
    const response = await handleProjectWorkflowAction(
      new Request("https://signflow.test/api/projects/41/workflow", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "survey-01",
        },
        body: JSON.stringify({
          action: "SAVE_SURVEY",
          expectedVersion: 1,
          payload: {
            measurementReference: "Storefront width 24 ft",
            conditions: "Brick facade",
          },
        }),
      }),
      "41",
      deps,
    );

    expect(response.status).toBe(200);
    expect(calls).toEqual([
      expect.objectContaining({
        projectId: "41",
        action: "SAVE_SURVEY",
        expectedVersion: 1,
        idempotencyKey: "survey-01",
        commandHash: "workflow-hash",
        payload: {
          measurementReference: "Storefront width 24 ft",
          conditions: "Brick facade",
        },
      }),
    ]);
  });

  it("adds a real Sign through the tenant-derived command boundary", async () => {
    const calls: unknown[] = [];
    const deps = dependencies();
    deps.hashCommand = async () => "sign-hash";
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      addSign: async (input) => {
        calls.push(input);
        return {
          projectId: "41",
          signId: "91",
          resultingVersion: 2,
          replayed: false,
        };
      },
    };

    const response = await handleAddProjectSign(
      new Request("https://signflow.test/api/projects/41/signs", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "add-sign-01",
        },
        body: JSON.stringify({
          expectedVersion: 1,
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
        }),
      }),
      "41",
      deps,
    );

    expect(response.status).toBe(201);
    expect(calls).toEqual([
      {
        organizationId: "7",
        actorUserId: "user-a",
        projectId: "41",
        expectedVersion: 1,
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
        commandHash: "sign-hash",
        traceId: "trace-project-create",
      },
    ]);
    expect(await response.json()).toEqual({
      result: {
        projectId: "41",
        signId: "91",
        resultingVersion: 2,
        replayed: false,
      },
      traceId: "trace-project-create",
    });
  });

  it("rejects invalid Sign data before the command port", async () => {
    const deps = dependencies();
    const addSign = vi.fn();
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      addSign,
    };
    const response = await handleAddProjectSign(
      new Request("https://signflow.test/api/projects/41/signs", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "add-sign-02",
        },
        body: JSON.stringify({
          expectedVersion: 1,
          name: "Front channel letters",
          color: "orange",
          pinShape: "WALL",
          border: true,
          pinLabel: "TOO-LONG",
          organizationId: "other",
        }),
      }),
      "41",
      deps,
    );

    expect(response.status).toBe(400);
    expect(addSign).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({ code: "PROJECT_SIGN_BODY_INVALID" });
  });

  it("persists a map placement through the tenant-derived command boundary", async () => {
    const calls: unknown[] = [];
    const loadProject = vi.fn(async () => ({
      project: { id: "41", organization_id: "7" },
      sites: [], contacts: [], surveyors: [], maps: [],
      signs: [{ id: "91", organization_id: "7", placements: [{ id: "501", organization_id: "7", map_id: "12", x: 0.25, y: 0.75 }] }],
      opportunity_links: [], stage_events: [],
    }));
    const deps = dependencies();
    deps.hashCommand = async () => "placement-hash";
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      upsertSignPlacement: async (input) => {
        calls.push(input);
        return {
          projectId: "41",
          signId: "91",
          mapId: "12",
          resultingVersion: 3,
          replayed: false,
        };
      },
    };

    const response = await handleUpsertProjectSignPlacement(
      new Request("https://signflow.test/api/projects/41/signs/91/placement", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "move-sign-01",
        },
        body: JSON.stringify({
          expectedVersion: 2,
          mapId: "12",
          x: 0.25,
          y: 0.75,
        }),
      }),
      "41",
      "91",
      deps,
    );

    expect(response.status).toBe(200);
    expect(loadProject).toHaveBeenCalledWith("user-a", "41");
    expect(await response.json()).toMatchObject({
      confirmedPlacement: { signId: "91", mapId: "12", pinId: "501", x: 0.25, y: 0.75 },
    });
    expect(calls).toEqual([{
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      signId: "91",
      expectedVersion: 2,
      mapId: "12",
      x: 0.25,
      y: 0.75,
      idempotencyKey: "move-sign-01",
      commandHash: "placement-hash",
      traceId: "trace-project-create",
    }]);
  });

  it("does not acknowledge a move if the database read model still has the old coordinate", async () => {
    const deps = dependencies();
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => ({
        project: { id: "41", organization_id: "7" },
        sites: [], contacts: [], surveyors: [], maps: [],
        signs: [{ id: "91", organization_id: "7", placements: [{ id: "501", organization_id: "7", map_id: "12", x: 0.1, y: 0.2 }] }],
        opportunity_links: [], stage_events: [],
      }),
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      upsertSignPlacement: async () => ({
        projectId: "41", signId: "91", mapId: "12", resultingVersion: 3, replayed: false,
      }),
    };
    const response = await handleUpsertProjectSignPlacement(
      new Request("https://signflow.test/api/projects/41/signs/91/placement", {
        method: "PATCH",
        headers: { "content-type": "application/json", "idempotency-key": "move-sign-readback" },
        body: JSON.stringify({ expectedVersion: 2, mapId: "12", x: 0.25, y: 0.75 }),
      }),
      "41", "91", deps,
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ code: "PROJECT_SIGN_PLACEMENT_NOT_CONFIRMED" });
  });

  it("identifies an unapplied placement runtime fix instead of reporting an unexplained 500", async () => {
    const deps = dependencies();
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      upsertSignPlacement: async () => {
        throw new ProjectDatabaseError("upsert_project_sign_placement", "42702");
      },
    };
    const response = await handleUpsertProjectSignPlacement(
      new Request("https://signflow.test/api/projects/41/signs/91/placement", {
        method: "PATCH",
        headers: { "content-type": "application/json", "idempotency-key": "move-sign-runtime-check" },
        body: JSON.stringify({ expectedVersion: 2, mapId: "12", x: 0.25, y: 0.75 }),
      }),
      "41", "91", deps,
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      code: "PROJECT_SIGN_PLACEMENT_SCHEMA_OUTDATED",
      databaseCode: "42702",
      resource: "upsert_project_sign_placement",
    });
  });

  it("updates persisted Sign metadata through the tenant-derived command boundary", async () => {
    const updateSign = vi.fn(async () => ({
      projectId: "41",
      signId: "91",
      resultingVersion: 4,
      replayed: false,
    }));
    const deps = dependencies();
    deps.hashCommand = async () => "update-sign-hash";
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      updateSign,
    };

    const response = await handleUpdateProjectSign(
      new Request("https://signflow.test/api/projects/41/signs/91", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "update-sign-01",
        },
        body: JSON.stringify({
          expectedVersion: 3,
          name: "North entry",
          color: "#3B82F6",
          pinShape: "DIAMOND",
          border: false,
          pinLabel: "S2",
        }),
      }),
      "41",
      "91",
      deps,
    );

    expect(response.status).toBe(200);
    expect(updateSign).toHaveBeenCalledWith(expect.objectContaining({
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      signId: "91",
      expectedVersion: 3,
      pinShape: "DIAMOND",
      border: false,
      idempotencyKey: "update-sign-01",
      commandHash: "update-sign-hash",
    }));
  });

  it("deletes a persisted Sign through the versioned command boundary", async () => {
    const deleteSign = vi.fn(async () => ({
      projectId: "41",
      signId: "91",
      resultingVersion: 5,
      replayed: false,
    }));
    const deps = dependencies();
    deps.hashCommand = async () => "delete-sign-hash";
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      deleteSign,
    };

    const response = await handleDeleteProjectSign(
      new Request("https://signflow.test/api/projects/41/signs/91", {
        method: "DELETE",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "delete-sign-01",
        },
        body: JSON.stringify({ expectedVersion: 4 }),
      }),
      "41",
      "91",
      deps,
    );

    expect(response.status).toBe(200);
    expect(deleteSign).toHaveBeenCalledWith(expect.objectContaining({
      organizationId: "7",
      actorUserId: "user-a",
      projectId: "41",
      signId: "91",
      expectedVersion: 4,
      idempotencyKey: "delete-sign-01",
      commandHash: "delete-sign-hash",
    }));
  });

  it("blocks deletion after a Proposal is published with a stable conflict code", async () => {
    const deps = dependencies();
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      deleteSign: async () => {
        throw new ProjectDatabaseError(
          "delete_project_sign", "23514", "PROJECT_SIGN_DELETE_PUBLISHED_FORBIDDEN",
        );
      },
    };
    const response = await handleDeleteProjectSign(
      new Request("https://signflow.test/api/projects/41/signs/91", {
        method: "DELETE",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "delete-sign-after-proposal",
        },
        body: JSON.stringify({ expectedVersion: 4 }),
      }),
      "41", "91", deps,
    );
    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe("PROJECT_SIGN_DELETE_PUBLISHED_FORBIDDEN");
  });

  it("rejects browser-supplied fake signature state", async () => {
    const deps = dependencies();
    deps.projectProjectionPort = {
      listProjects: async () => ({ projects: [], next_cursor: null }),
      loadProject: async () => null,
      linkOpportunity: async () => linkResult(),
      unlinkOpportunity: async () => linkResult(false),
      advanceWorkflow: async () => {
        throw new Error("must not be called");
      },
    };
    const response = await handleProjectWorkflowAction(
      new Request("https://signflow.test/api/projects/41/workflow", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": "proposal-01",
        },
        body: JSON.stringify({
          action: "PUBLISH_PROPOSAL",
          expectedVersion: 2,
          payload: {
            priceCents: 125000,
            published: true,
            sellerSigned: true,
            clientSigned: true,
          },
        }),
      }),
      "41",
      deps,
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "PROJECT_WORKFLOW_BODY_INVALID",
    });
  });
});

import type {
  CreateProjectCommand,
  CreateProjectResult,
  ProjectCreationPort,
  ProjectOpportunityLinkResult,
} from "@signflow/workflow-core";
import { describe, expect, it } from "vitest";

import {
  handleCreateProject,
  handleProjectDetail,
  handleProjectList,
  handleProjectOpportunityLink,
  type ProjectHttpDependencies,
} from "./project-http";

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
});

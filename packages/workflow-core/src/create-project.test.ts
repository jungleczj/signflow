import { describe, expect, it } from "vitest";

import { createProject, PROJECT_MILESTONES } from "./index";
import type { CreateProjectCommand, CreateProjectResult } from "./index";

const command: CreateProjectCommand = {
  organizationId: "org_01",
  actorUserId: "user_01",
  idempotencyKey: "project-001",
  traceId: "trace-001",
  origin: "MANUAL",
  originOpportunityId: null,
  externalImportRef: null,
  verticalKey: "SIGNAGE",
  client: { name: "Northwind Bakery" },
  project: { name: "Downtown Refresh", notes: "Replace exterior sign" },
  site: {
    addressLine1: "100 Main Street",
    city: "Austin",
    region: "TX",
    postalCode: "78701",
    countryCode: "US",
    latitude: null,
    longitude: null,
  },
  contacts: [
    {
      name: "Taylor Smith",
      email: "taylor@example.com",
      phone: null,
      role: "PRIMARY",
    },
  ],
  maps: [],
  verticalPayload: { version: 1 },
};

class RecordingProjectCreationPort {
  readonly commands: CreateProjectCommand[] = [];

  constructor(private readonly result: CreateProjectResult) {}

  async createAtomically(
    receivedCommand: CreateProjectCommand,
  ): Promise<CreateProjectResult> {
    this.commands.push(receivedCommand);
    return this.result;
  }
}

describe("createProject", () => {
  it("accepts a manual project without an Opportunity and delegates it once", async () => {
    const port = new RecordingProjectCreationPort({
      status: "CREATED",
      projectId: "project_01",
    });

    await expect(createProject(command, port)).resolves.toEqual({
      status: "CREATED",
      projectId: "project_01",
    });
    expect(port.commands).toEqual([command]);
  });

  it("accepts blank Project notes because the approved New Project field is optional", async () => {
    const port = new RecordingProjectCreationPort({
      status: "CREATED",
      projectId: "project_01",
    });

    await expect(
      createProject(
        { ...command, project: { ...command.project, notes: "" } },
        port,
      ),
    ).resolves.toEqual({ status: "CREATED", projectId: "project_01" });
    expect(port.commands).toHaveLength(1);
  });

  it("rejects an Opportunity conversion without an Opportunity before delegation", async () => {
    const port = new RecordingProjectCreationPort({
      status: "CREATED",
      projectId: "project_01",
    });

    await expect(
      createProject(
        { ...command, origin: "OPPORTUNITY_CONVERSION", originOpportunityId: null },
        port,
      ),
    ).resolves.toEqual({
      status: "REJECTED",
      reason: "ORIGIN_OPPORTUNITY_REQUIRED",
    });
    expect(port.commands).toHaveLength(0);
  });

  it("rejects a CRM import without an external reference before delegation", async () => {
    const port = new RecordingProjectCreationPort({
      status: "CREATED",
      projectId: "project_01",
    });

    await expect(
      createProject({ ...command, origin: "CRM_IMPORT" }, port),
    ).resolves.toEqual({
      status: "REJECTED",
      reason: "EXTERNAL_IMPORT_REF_REQUIRED",
    });
    expect(port.commands).toHaveLength(0);
  });

  it("rejects a vertical key outside the server contract before delegation", async () => {
    const port = new RecordingProjectCreationPort({
      status: "CREATED",
      projectId: "project_01",
    });
    const invalidVerticalCommand = {
      ...command,
      verticalKey: "PICKLEBALL",
    } as unknown as CreateProjectCommand;

    await expect(createProject(invalidVerticalCommand, port)).resolves.toEqual({
      status: "REJECTED",
      reason: "VERTICAL_PAYLOAD_INVALID",
    });
    expect(port.commands).toHaveLength(0);
  });

  it.each([
    ["client", { name: " " }],
    ["project", { name: " ", notes: "notes" }],
    [
      "site",
      {
        ...command.site,
        city: " ",
      },
    ],
  ] as const)("rejects a blank required %s field before delegation", async (field, value) => {
    const port = new RecordingProjectCreationPort({
      status: "CREATED",
      projectId: "project_01",
    });

    await expect(
      createProject({ ...command, [field]: value }, port),
    ).resolves.toEqual({
      status: "REJECTED",
      reason: "VERTICAL_PAYLOAD_INVALID",
    });
    expect(port.commands).toHaveLength(0);
  });

  it("rejects more than one primary contact before delegation", async () => {
    const port = new RecordingProjectCreationPort({
      status: "CREATED",
      projectId: "project_01",
    });

    await expect(
      createProject(
        {
          ...command,
          contacts: [
            ...command.contacts,
            {
              name: "Morgan Chen",
              email: null,
              phone: "555-0100",
              role: "PRIMARY",
            },
          ],
        },
        port,
      ),
    ).resolves.toEqual({
      status: "REJECTED",
      reason: "VERTICAL_PAYLOAD_INVALID",
    });
    expect(port.commands).toHaveLength(0);
  });
});

describe("PROJECT_MILESTONES", () => {
  it("provides each workflow milestone once in chronological order", () => {
    expect(PROJECT_MILESTONES).toEqual([
      "details_complete",
      "codes_ready",
      "survey_complete",
      "concept_selected",
      "pricing_frozen",
      "proposal_published",
      "agreement_executed",
      "handoff_released",
    ]);
    expect(new Set(PROJECT_MILESTONES)).toHaveLength(PROJECT_MILESTONES.length);
  });

  it("uses vertical-neutral milestone identifiers", () => {
    expect(PROJECT_MILESTONES.every((milestone) => !milestone.includes("sign"))).toBe(
      true,
    );
  });
});

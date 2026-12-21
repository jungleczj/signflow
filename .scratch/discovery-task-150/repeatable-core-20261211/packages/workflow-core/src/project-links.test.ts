import { describe, expect, it } from "vitest";

import {
  linkOpportunity,
  ProjectOpportunityLinkError,
  unlinkOpportunity,
  type ProjectOpportunityLinkCommand,
  type ProjectOpportunityLinkPort,
  type ProjectOpportunityLinkResult,
} from "./project-links";

const command: ProjectOpportunityLinkCommand = {
  organizationId: "7",
  actorUserId: "user-a",
  projectId: "41",
  opportunityId: "9",
  expectedVersion: 3,
  idempotencyKey: "project-link-01",
  commandHash: "hash-01",
  traceId: "trace-01",
};

function result(
  action: "LINK" | "UNLINK",
  replayed = false,
): ProjectOpportunityLinkResult {
  const linked = action === "LINK";
  return {
    projectId: "41",
    opportunityId: "9",
    resultingVersion: 4,
    replayed,
    audit: {
      actorUserId: "user-a",
      occurredAt: "2026-09-18T08:30:00.000Z",
      before: { opportunityId: "9", linked: !linked },
      after: { opportunityId: "9", linked },
    },
  };
}

describe("Project Opportunity links", () => {
  it.each([
    ["LINK", linkOpportunity],
    ["UNLINK", unlinkOpportunity],
  ] as const)("preserves Project identity and returns a complete %s audit", async (action, execute) => {
    const expected = result(action);
    const port: ProjectOpportunityLinkPort = {
      linkAtomically: async () => expected,
      unlinkAtomically: async () => expected,
    };

    await expect(execute(command, port)).resolves.toEqual(expected);
  });

  it("returns the original persisted result on an identical replay", async () => {
    const first = result("LINK");
    const replay = { ...first, replayed: true };
    let calls = 0;
    const port: ProjectOpportunityLinkPort = {
      linkAtomically: async () => (calls++ === 0 ? first : replay),
      unlinkAtomically: async () => result("UNLINK"),
    };

    await expect(linkOpportunity(command, port)).resolves.toEqual(first);
    await expect(linkOpportunity(command, port)).resolves.toEqual(replay);
    expect(replay.audit).toEqual(first.audit);
  });

  it("rejects an invalid expected version before persistence", async () => {
    let persisted = false;
    const port: ProjectOpportunityLinkPort = {
      linkAtomically: async () => {
        persisted = true;
        return result("LINK");
      },
      unlinkAtomically: async () => result("UNLINK"),
    };

    await expect(
      linkOpportunity({ ...command, expectedVersion: 0 }, port),
    ).rejects.toMatchObject({ code: "PROJECT_LINK_COMMAND_INVALID" });
    expect(persisted).toBe(false);
  });

  it("fails closed if persistence changes the Project identity", async () => {
    const port: ProjectOpportunityLinkPort = {
      linkAtomically: async () => ({ ...result("LINK"), projectId: "42" }),
      unlinkAtomically: async () => result("UNLINK"),
    };

    await expect(linkOpportunity(command, port)).rejects.toBeInstanceOf(
      ProjectOpportunityLinkError,
    );
  });
});

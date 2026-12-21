import { describe, expect, it } from "vitest";

import {
  handleOpportunityCommand,
  handleOpportunityDetail,
  type OpportunityCommandDependencies,
} from "./command-http";

function dependencies(
  overrides: Partial<OpportunityCommandDependencies> = {},
): OpportunityCommandDependencies {
  return {
    verifiedActorUserId: async () => "user-a",
    findActiveMembership: async () => ({
      organizationId: "7",
      actorUserId: "user-a",
      role: "sales",
    }),
    loadDetail: async () => ({ id: "41", organizationId: "7", version: 3 }),
    executeReview: async () => ({
      resultingStage: "CONFIRMED",
      resultingVersion: 4,
      replayed: false,
    }),
    executeAssign: async () => ({ resultingVersion: 4, replayed: false }),
    executeNextAction: async () => ({ resultingVersion: 4, replayed: false }),
    executeSuppress: async () => ({ resultingVersion: 4, replayed: false }),
    traceId: () => "trace-test",
    hashCommand: async () => "hash-test",
    ...overrides,
  };
}

describe("opportunity HTTP commands", () => {
  it("derives detail organization from the verified active membership", async () => {
    const seen: unknown[] = [];
    const response = await handleOpportunityDetail(
      new Request(
        "https://signflow.test/api/opportunities/41?organizationId=999",
      ),
      "41",
      dependencies({
        loadDetail: async (input) => {
          seen.push(input);
          return { id: "41", organizationId: "7", version: 3 };
        },
      }),
    );
    expect(response.status).toBe(200);
    expect(seen).toEqual([
      { organizationId: "7", opportunityId: "41", actorUserId: "user-a" },
    ]);
  });

  it("rejects unauthenticated commands before database access", async () => {
    let calls = 0;
    const response = await handleOpportunityCommand(
      commandRequest("review", {
        action: "CONFIRM",
        expectedVersion: 3,
        reason: "Verified",
      }),
      "41",
      "review",
      dependencies({
        verifiedActorUserId: async () => null,
        findActiveMembership: async () => {
          calls += 1;
          return null;
        },
      }),
    );
    expect(response.status).toBe(401);
    expect(calls).toBe(0);
  });

  it("requires the caller idempotency key", async () => {
    const response = await handleOpportunityCommand(
      new Request("https://signflow.test/api/opportunities/41/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "CONFIRM", expectedVersion: 3 }),
      }),
      "41",
      "review",
      dependencies(),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "IDEMPOTENCY_KEY_REQUIRED",
    });
  });

  it("binds organization, actor, trace, version and hash for review", async () => {
    const seen: unknown[] = [];
    const response = await handleOpportunityCommand(
      commandRequest("review", {
        action: "CONFIRM",
        expectedVersion: 3,
        reason: "Evidence verified",
      }),
      "41",
      "review",
      dependencies({
        executeReview: async (input) => {
          seen.push(input);
          return {
            resultingStage: "CONFIRMED",
            resultingVersion: 4,
            replayed: false,
          };
        },
      }),
    );
    expect(response.status).toBe(200);
    expect(seen).toEqual([
      {
        organizationId: "7",
        opportunityId: "41",
        actorUserId: "user-a",
        action: "CONFIRM",
        expectedVersion: 3,
        mergeTargetOpportunityId: null,
        reason: "Evidence verified",
        idempotencyKey: "idem-test",
        commandHash: "hash-test",
        traceId: "trace-test",
      },
    ]);
  });

  it.each([
    ["assign", { expectedVersion: 3, assigneeUserId: "user-b" }],
    [
      "next-action",
      {
        expectedVersion: 3,
        nextAction: "Call owner",
        nextActionDueAt: "2026-09-05T17:00:00Z",
      },
    ],
    ["suppress", { expectedVersion: 3, reason: "Do not contact" }],
  ] as const)(
    "routes %s through its explicit RPC adapter",
    async (command, body) => {
      const calls = { assign: 0, next: 0, suppress: 0 };
      const response = await handleOpportunityCommand(
        commandRequest(command, body),
        "41",
        command,
        dependencies({
          executeAssign: async () => {
            calls.assign += 1;
            return { resultingVersion: 4, replayed: false };
          },
          executeNextAction: async () => {
            calls.next += 1;
            return { resultingVersion: 4, replayed: false };
          },
          executeSuppress: async () => {
            calls.suppress += 1;
            return { resultingVersion: 4, replayed: false };
          },
        }),
      );
      expect(response.status).toBe(200);
      expect(calls).toEqual({
        assign: command === "assign" ? 1 : 0,
        next: command === "next-action" ? 1 : 0,
        suppress: command === "suppress" ? 1 : 0,
      });
    },
  );

  it("rejects malformed review commands without invoking an RPC", async () => {
    let calls = 0;
    const response = await handleOpportunityCommand(
      commandRequest("review", { action: "AUTO_CONTACT", expectedVersion: 3 }),
      "41",
      "review",
      dependencies({
        executeReview: async () => {
          calls += 1;
          throw new Error("unreachable");
        },
      }),
    );
    expect(response.status).toBe(400);
    expect(calls).toBe(0);
  });
});

function commandRequest(command: string, body: unknown): Request {
  return new Request(`https://signflow.test/api/opportunities/41/${command}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": "idem-test",
    },
    body: JSON.stringify(body),
  });
}

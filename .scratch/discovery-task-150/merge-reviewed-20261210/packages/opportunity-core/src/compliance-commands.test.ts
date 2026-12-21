import { describe, expect, it } from "vitest";

import {
  assignOpportunity,
  setNextAction,
  type OpportunityOperationsPorts,
} from "./assignment-service";
import { reviewOpportunity } from "./review-command";
import { suppressEntity, type SuppressionPorts } from "./suppression-service";
import type { ReviewPorts } from "./types";

const commandBase = {
  organizationId: "org-1",
  opportunityId: "opp-1",
  actorUserId: "user-1",
  expectedVersion: 2,
  idempotencyKey: "command-1",
  traceId: "trace-1",
};

describe("compliance commands", () => {
  it.each(["REJECT", "MERGE", "SUPPRESS"] as const)(
    "requires a reason for %s",
    async (action) => {
      const ports = {
        findStoredReviewResult: async () => null,
        loadOpportunity: async () => ({
          id: "opp-1",
          organizationId: "org-1",
          stage: "REVIEW" as const,
          version: 2,
        }),
        isSuppressed: async () => false,
        commitReviewAtomically: async () => {
          throw new Error("SHOULD_NOT_COMMIT");
        },
      } satisfies ReviewPorts;

      await expect(
        reviewOpportunity(
          {
            ...commandBase,
            action,
            mergeTargetOpportunityId: action === "MERGE" ? "opp-2" : undefined,
          },
          ports,
        ),
      ).rejects.toThrow("REVIEW_REASON_REQUIRED");
    },
  );

  it("blocks assignment when suppression is active", async () => {
    const ports = operationPorts({ suppressed: true });

    await expect(
      assignOpportunity({ ...commandBase, assigneeUserId: "user-2" }, ports),
    ).resolves.toMatchObject({ status: "REJECTED", reason: "SUPPRESSED" });
    expect(ports.effects).toBe(0);
  });

  it("applies one assignment effect across ten concurrent submits", async () => {
    const ports = operationPorts();
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        assignOpportunity({ ...commandBase, assigneeUserId: "user-2" }, ports),
      ),
    );

    expect(ports.effects).toBe(1);
    expect(results.filter(({ replayed }) => replayed)).toHaveLength(9);
  });

  it("validates and persists the next action as an audited command", async () => {
    const ports = operationPorts();
    const result = await setNextAction(
      {
        ...commandBase,
        action: "Call facilities manager",
        dueAt: "2026-09-03T15:00:00.000Z",
      },
      ports,
    );

    expect(result).toMatchObject({
      status: "APPLIED",
      version: 3,
      replayed: false,
    });
    expect(ports.effects).toBe(1);
  });

  it("makes organization/entity suppression permanent and idempotent", async () => {
    const seen = new Map<string, string>();
    let effects = 0;
    const ports: SuppressionPorts = {
      async commit(command, fingerprint) {
        const key = `${command.organizationId}:${command.idempotencyKey}`;
        const previous = seen.get(key);
        if (previous) {
          return previous === fingerprint
            ? { status: "REPLAY" }
            : { status: "CONFLICT" };
        }
        seen.set(key, fingerprint);
        effects += 1;
        return { status: "COMMITTED" };
      },
    };
    const command = {
      organizationId: "org-1",
      entityId: "entity-1",
      actorUserId: "user-1",
      reason: "Requested no contact",
      idempotencyKey: "suppress-1",
      traceId: "trace-1",
    };

    const first = await suppressEntity(command, ports);
    const replay = await suppressEntity(command, ports);

    expect(first).toEqual({ status: "APPLIED", replayed: false });
    expect(replay).toEqual({ status: "APPLIED", replayed: true });
    expect(effects).toBe(1);
  });
});

function operationPorts(input: { suppressed?: boolean } = {}) {
  const results = new Map<string, string>();
  const ports: OpportunityOperationsPorts & { effects: number } = {
    effects: 0,
    async isSuppressed() {
      return input.suppressed ?? false;
    },
    async commit(command, fingerprint) {
      const key = `${command.organizationId}:${command.idempotencyKey}`;
      const previous = results.get(key);
      if (previous) {
        return previous === fingerprint
          ? { status: "REPLAY", version: 3 }
          : { status: "CONFLICT" };
      }
      results.set(key, fingerprint);
      ports.effects += 1;
      return { status: "COMMITTED", version: 3 };
    },
  };
  return ports;
}

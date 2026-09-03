import { describe, expect, it } from "vitest";

import { reviewOpportunity } from "./review-command";
import type {
  CommitReviewInput,
  Opportunity,
  ReviewPorts,
  StoredReviewResult,
} from "./types";

const baseOpportunity: Opportunity = {
  id: "opp_01",
  organizationId: "org_01",
  stage: "REVIEW",
  version: 3,
};

const command = {
  organizationId: "org_01",
  opportunityId: "opp_01",
  actorUserId: "user_01",
  action: "CONFIRM" as const,
  expectedVersion: 3,
  idempotencyKey: "review-001",
  traceId: "trace-001",
};

class MemoryReviewPorts implements ReviewPorts {
  opportunity = baseOpportunity;
  suppressed = false;
  businessEffects = 0;
  private readonly results = new Map<string, StoredReviewResult>();

  async loadOpportunity(
    organizationId: string,
    opportunityId: string,
  ): Promise<Opportunity | null> {
    return this.opportunity.organizationId === organizationId &&
      this.opportunity.id === opportunityId
      ? this.opportunity
      : null;
  }

  async findStoredReviewResult(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<StoredReviewResult | null> {
    return this.results.get(`${organizationId}:${idempotencyKey}`) ?? null;
  }

  async isSuppressed(): Promise<boolean> {
    return this.suppressed;
  }

  async commitReviewAtomically(input: CommitReviewInput) {
    const key = `${input.command.organizationId}:${input.command.idempotencyKey}`;
    const existing = this.results.get(key);

    if (existing) {
      return existing.commandFingerprint === input.commandFingerprint
        ? ({ status: "IDEMPOTENCY_REPLAY", stored: existing } as const)
        : ({ status: "IDEMPOTENCY_CONFLICT" } as const);
    }

    if (
      this.opportunity.organizationId !== input.command.organizationId ||
      this.opportunity.id !== input.command.opportunityId ||
      this.opportunity.version !== input.command.expectedVersion
    ) {
      return { status: "VERSION_CONFLICT" } as const;
    }

    const result = {
      status: "APPLIED",
      replayed: false,
      opportunity: input.nextOpportunity,
      audit: input.audit,
    } as const;
    this.results.set(key, {
      commandFingerprint: input.commandFingerprint,
      result,
    });
    this.opportunity = input.nextOpportunity;
    this.businessEffects += 1;
    return { status: "COMMITTED", result } as const;
  }
}

describe("reviewOpportunity", () => {
  it.each([
    ["actorUserId", "", "ACTOR_USER_ID_REQUIRED"],
    ["idempotencyKey", "", "IDEMPOTENCY_KEY_REQUIRED"],
    ["traceId", "", "TRACE_ID_REQUIRED"],
  ] as const)("rejects a missing %s", async (field, value, reason) => {
    const ports = new MemoryReviewPorts();

    await expect(
      reviewOpportunity({ ...command, [field]: value }, ports),
    ).rejects.toThrow(reason);
    expect(ports.businessEffects).toBe(0);
  });

  it("rejects expected version zero before persistence", async () => {
    const ports = new MemoryReviewPorts();

    await expect(
      reviewOpportunity({ ...command, expectedVersion: 0 }, ports),
    ).rejects.toThrow("EXPECTED_VERSION_INVALID");
  });

  it("rejects reuse of an idempotency key for a different command", async () => {
    const ports = new MemoryReviewPorts();
    await reviewOpportunity(command, ports);
    ports.opportunity = {
      id: "opp_02",
      organizationId: "org_01",
      stage: "REVIEW",
      version: 3,
    };

    await expect(
      reviewOpportunity(
        {
          ...command,
          opportunityId: "opp_02",
          action: "REJECT",
          reason: "Not a fit",
        },
        ports,
      ),
    ).resolves.toEqual({
      status: "REJECTED",
      replayed: false,
      reason: "IDEMPOTENCY_CONFLICT",
    });
    expect(ports.businessEffects).toBe(1);
  });

  it("blocks confirmation when organization suppression is active", async () => {
    const ports = new MemoryReviewPorts();
    ports.suppressed = true;

    await expect(reviewOpportunity(command, ports)).resolves.toEqual({
      status: "REJECTED",
      replayed: false,
      reason: "SUPPRESSED",
    });
    expect(ports.businessEffects).toBe(0);
  });

  it("applies one audited business effect across 20 concurrent replays", async () => {
    const ports = new MemoryReviewPorts();

    const results = await Promise.all(
      Array.from({ length: 20 }, () => reviewOpportunity(command, ports)),
    );

    expect(ports.businessEffects).toBe(1);
    expect(results.filter((result) => result.replayed)).toHaveLength(19);
    expect(results[0]).toMatchObject({
      status: "APPLIED",
      opportunity: { stage: "CONFIRMED", version: 4 },
      audit: {
        actorUserId: "user_01",
        traceId: "trace-001",
        fromStage: "REVIEW",
        toStage: "CONFIRMED",
      },
    });
  });

  it("atomically rejects one of two concurrent commands for the same version", async () => {
    const ports = new MemoryReviewPorts();

    const results = await Promise.all([
      reviewOpportunity(
        { ...command, idempotencyKey: "review-confirm" },
        ports,
      ),
      reviewOpportunity(
        {
          ...command,
          action: "REJECT",
          reason: "Not a fit",
          idempotencyKey: "review-reject",
        },
        ports,
      ),
    ]);

    expect(ports.businessEffects).toBe(1);
    expect(results.filter(({ status }) => status === "APPLIED")).toHaveLength(
      1,
    );
    expect(results).toContainEqual({
      status: "REJECTED",
      replayed: false,
      reason: "VERSION_CONFLICT",
    });
  });
});

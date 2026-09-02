import { describe, expect, it } from "vitest";

import { reviewOpportunity } from "./review-command";
import type {
  CommitReviewInput,
  Opportunity,
  ReviewPorts,
  ReviewResult,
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
  private readonly results = new Map<string, ReviewResult>();

  async loadOpportunity(
    organizationId: string,
    opportunityId: string,
  ): Promise<Opportunity | null> {
    return this.opportunity.organizationId === organizationId &&
      this.opportunity.id === opportunityId
      ? this.opportunity
      : null;
  }

  async findReviewResult(
    organizationId: string,
    idempotencyKey: string,
  ): Promise<ReviewResult | null> {
    return this.results.get(`${organizationId}:${idempotencyKey}`) ?? null;
  }

  async isSuppressed(): Promise<boolean> {
    return this.suppressed;
  }

  async commitReview(input: CommitReviewInput): Promise<ReviewResult> {
    const key = `${input.command.organizationId}:${input.command.idempotencyKey}`;
    const existing = this.results.get(key);

    if (existing) {
      return existing.status === "APPLIED"
        ? { ...existing, replayed: true }
        : existing;
    }

    await Promise.resolve();
    const afterWait = this.results.get(key);
    if (afterWait) {
      return afterWait.status === "APPLIED"
        ? { ...afterWait, replayed: true }
        : afterWait;
    }

    const result: ReviewResult = {
      status: "APPLIED",
      replayed: false,
      opportunity: input.nextOpportunity,
      audit: input.audit,
    };
    this.results.set(key, result);
    this.opportunity = input.nextOpportunity;
    this.businessEffects += 1;
    return result;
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
});

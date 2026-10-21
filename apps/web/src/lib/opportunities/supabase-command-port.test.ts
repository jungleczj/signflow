import { describe, expect, it } from "vitest";

import { createSupabaseOpportunityCommandPort } from "./supabase-command-port";

describe("Supabase opportunity command port", () => {
  it("maps the authenticated review command to the approved API RPC", async () => {
    const calls: unknown[] = [];
    const port = createSupabaseOpportunityCommandPort({
      from: () => query({ data: null, error: null }),
      async rpc(name, args) {
        calls.push({ name, args });
        return {
          data: [
            {
              resulting_stage: "CONFIRMED",
              resulting_version: 4,
              replayed: false,
            },
          ],
          error: null,
        };
      },
    });
    await expect(
      port.executeReview({
        organizationId: "7",
        opportunityId: "41",
        actorUserId: "user-a",
        action: "CONFIRM",
        expectedVersion: 3,
        mergeTargetOpportunityId: null,
        reason: "Verified",
        idempotencyKey: "idem",
        commandHash: "hash",
        traceId: "trace",
      }),
    ).resolves.toEqual({
      resultingStage: "CONFIRMED",
      resultingVersion: 4,
      replayed: false,
    });
    expect(calls).toEqual([
      {
        name: "review_opportunity",
        args: {
          p_organization_id: "7",
          p_opportunity_id: "41",
          p_action: "CONFIRM",
          p_expected_version: 3,
          p_merge_target_opportunity_id: null,
          p_reason: "Verified",
          p_idempotency_key: "idem",
          p_command_hash: "hash",
          p_trace_id: "trace",
        },
      },
    ]);
  });

  it("fails closed when an API query or RPC reports an error", async () => {
    const port = createSupabaseOpportunityCommandPort({
      from: () => query({ data: null, error: { message: "denied" } }),
      async rpc() {
        return { data: null, error: { message: "denied" } };
      },
    });
    await expect(port.findActiveMembership("user-a")).rejects.toThrow(
      "active_memberships: denied",
    );
  });
});

function query(result: { data: unknown; error: { message: string } | null }) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    limit: () => chain,
    maybeSingle: async () => result,
  };
  return chain;
}

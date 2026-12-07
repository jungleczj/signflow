import { describe, expect, it } from "vitest";

import {
  OpportunityQueryFailedError,
  createSupabaseOpportunityQueryPort,
} from "./supabase-port";

class Query {
  readonly operations: string[] = [];

  constructor(
    readonly table: string,
    private readonly result: Readonly<{
      data: unknown;
      error: Readonly<{ message: string }> | null;
    }>,
  ) {}

  select(columns: string) {
    this.operations.push(`select:${columns}`);
    return this;
  }

  eq(column: string, value: unknown) {
    this.operations.push(`eq:${column}:${String(value)}`);
    return this;
  }

  in(column: string, values: readonly string[]) {
    this.operations.push(`in:${column}:${values.join(",")}`);
    return this;
  }

  order(column: string) {
    this.operations.push(`order:${column}`);
    return this;
  }

  limit(value: number) {
    this.operations.push(`limit:${value}`);
    return this;
  }

  maybeSingle() {
    this.operations.push("maybeSingle");
    return Promise.resolve(this.result);
  }

  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?:
      | ((value: typeof this.result) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return Promise.resolve(this.result).then(onfulfilled, onrejected);
  }
}

describe("createSupabaseOpportunityQueryPort", () => {
  it("hydrates discovery facts only through the tenant-scoped evidence view", async () => {
    const queries: Query[] = [];
    const port = createSupabaseOpportunityQueryPort({
      from(table) {
        const query = new Query(table, { data: [], error: null });
        queries.push(query);
        return query;
      },
      rpc: async () => ({ data: [], error: null }),
    });
    await port.loadDiscoveryEvidence?.("7", ["41"]);
    expect(queries[0]?.table).toBe("opportunity_evidence");
    expect(queries[0]?.operations).toContain("eq:organization_id:7");
    expect(queries[0]?.operations).toContain("in:opportunity_id:41");
    expect(queries[0]?.operations.join(" ")).toContain("effective_at");
    expect(queries[0]?.operations.join(" ")).toContain(",evidence,");
  });
  it("queries only approved Data API views with tenant predicates", async () => {
    const queries: Query[] = [];
    const rpcCalls: unknown[] = [];
    const client = {
      from(table: string) {
        const query = new Query(table, { data: [], error: null });
        queries.push(query);
        return query;
      },
      async rpc(functionName: string, arguments_: Record<string, unknown>) {
        rpcCalls.push({ functionName, arguments_ });
        return {
          data: [
            {
              membership: {
                organization_id: 7,
                organization_name: "Northstar Signs",
                organization_slug: "northstar-signs",
                user_id: "actor-1",
                role: "owner",
                status: "active",
              },
              opportunities: [],
              evidence: [],
              source_health: [],
              next_cursor: null,
            },
          ],
          error: null,
        };
      },
    };
    const port = createSupabaseOpportunityQueryPort(client, {
      cacheNamespace: "supabase-port-contract",
      cacheTtlMs: 30_000,
      now: () => 1_000,
    });

    const workspace = await port.loadWorkspace?.("actor-1", 50);
    await port.loadWorkspace?.("actor-1", 50);
    await port.listOpportunities("7", 50);
    await port.listEvidence("7", ["41", "42"]);
    await port.listSourceHealth("7");

    expect(queries.map(({ table }) => table)).toEqual([
      "opportunities",
      "opportunity_evidence",
      "source_health",
    ]);
    expect(workspace?.organization.organization_id).toBe(7);
    expect(rpcCalls).toEqual([
      {
        functionName: "opportunity_workspace_page",
        arguments_: {
          p_actor_user_id: "actor-1",
          p_limit: 50,
          p_after_created_at: null,
          p_after_id: null,
        },
      },
    ]);
    expect(queries[0]?.operations).toContain("eq:organization_id:7");
    expect(queries[1]?.operations).toContain("in:opportunity_id:41,42");
    expect(queries[1]?.operations).toContain(
      "select:organization_id,opportunity_id,signal_id,source_key,source_provider,source_record_id,source_url,observed_at,raw_hash,license_decision,license_url",
    );
    expect(queries[1]?.operations.join(" ")).not.toMatch(/\bevidence\b/);
  });

  it("keeps cursor pages in separate cache entries", async () => {
    const calls: unknown[] = [];
    const client = {
      from: (table: string) => new Query(table, { data: [], error: null }),
      async rpc(functionName: string, arguments_: Record<string, unknown>) {
        calls.push({ functionName, arguments_ });
        return {
          data: [
            {
              membership: {
                organization_id: 7,
                organization_name: "Northstar Signs",
                organization_slug: "northstar-signs",
                user_id: "actor-1",
                role: "owner",
                status: "active",
              },
              opportunities: [],
              evidence: [],
              source_health: [],
              next_cursor: null,
            },
          ],
          error: null,
        };
      },
    };
    const port = createSupabaseOpportunityQueryPort(client, {
      cacheNamespace: "supabase-port-cursor-contract",
      now: () => 1_000,
    });

    await port.loadWorkspace?.("actor-1", 500, null);
    await port.loadWorkspace?.("actor-1", 500, {
      createdAt: "2026-09-04T08:00:00.000Z",
      id: "41",
    });

    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({
      arguments_: {
        p_after_created_at: "2026-09-04T08:00:00.000Z",
        p_after_id: "41",
      },
    });
  });

  it("surfaces a query error instead of returning a fake empty state", async () => {
    const port = createSupabaseOpportunityQueryPort({
      from: (table: string) =>
        new Query(table, {
          data: null,
          error: { message: "permission denied" },
        }),
      rpc: async () => ({
        data: null,
        error: { message: "permission denied" },
      }),
    });

    await expect(port.listSourceHealth("7")).rejects.toBeInstanceOf(
      OpportunityQueryFailedError,
    );
  });
});

import { describe, expect, it } from "vitest";
import { checkAccess, recordActionUsage, type AccessControlDeps } from "./access-control";

function deps(opts: {
  plan?: string | null;
  mode?: "shadow" | "enforce";
  appendEvent?: (e: { idempotencyKey: string; kind: string }) => Promise<boolean>;
} = {}): AccessControlDeps {
  return {
    entitlement: { readCompletedPlan: async () => opts.plan ?? null },
    ledger: {
      readQuota: async () => null,
      readEvents: async () => [],
      appendEvent: async (event) => opts.appendEvent?.(event) ?? true,
    },
    mode: opts.mode ?? "shadow",
  };
}

describe("checkAccess", () => {
  it("shadow mode with no subscription allows but flags", async () => {
    const d = await checkAccess(
      deps({ plan: null, mode: "shadow" }),
      { organizationId: 1 },
      { metric: "new_projects_per_month", requested: 1 },
    );
    expect(d.allowed).toBe(true);
    expect(d.wouldBlock).toBe(true);
    expect(d.featureAllowed).toBe(true);
  });

  it("enforce mode with no subscription blocks", async () => {
    const d = await checkAccess(
      deps({ plan: null, mode: "enforce" }),
      { organizationId: 1 },
      { metric: "new_projects_per_month", requested: 1 },
    );
    expect(d.allowed).toBe(false);
  });

  it("feature gate: Growth has client_pages, Starter does not", async () => {
    const growth = await checkAccess(
      deps({ plan: "growth", mode: "enforce" }),
      { organizationId: 1 },
      { metric: "seats", requested: 1, feature: "client_pages" },
    );
    expect(growth.featureAllowed).toBe(true);
    expect(growth.allowed).toBe(true);

    const starter = await checkAccess(
      deps({ plan: "starter", mode: "enforce" }),
      { organizationId: 1 },
      { metric: "seats", requested: 1, feature: "client_pages" },
    );
    expect(starter.featureAllowed).toBe(false);
    expect(starter.allowed).toBe(false);
    expect(starter.wouldBlock).toBe(true);
  });

  it("feature gate in shadow mode flags but allows", async () => {
    const d = await checkAccess(
      deps({ plan: "starter", mode: "shadow" }),
      { organizationId: 1 },
      { metric: "seats", requested: 1, feature: "e_signature" },
    );
    expect(d.featureAllowed).toBe(false);
    expect(d.allowed).toBe(true);
    expect(d.wouldBlock).toBe(true);
  });

  it("Scale seats are unlimited — never blocks even at huge usage", async () => {
    const d = await checkAccess(
      {
        ...deps({ plan: "scale", mode: "enforce" }),
        ledger: {
          readQuota: async () => -1,
          readEvents: async () => [],
          appendEvent: async () => true,
        },
      },
      { organizationId: 1 },
      { metric: "seats", requested: 5000 },
    );
    expect(d.allowed).toBe(true);
    expect(d.reason).toBe("UNLIMITED");
  });
});

describe("recordActionUsage", () => {
  it("writes a paired RESERVE and SETTLE", async () => {
    const keys: string[] = [];
    await recordActionUsage(
      deps({ appendEvent: async ({ idempotencyKey }) => { keys.push(idempotencyKey); return true; } }),
      { organizationId: 1 },
      { metric: "new_projects_per_month", quantity: 1, idempotencyKey: "project:42" },
    );
    expect(keys).toEqual(["reserve:project:42", "settle:project:42"]);
  });

  it("stops on a replayed RESERVE (no SETTLE)", async () => {
    const keys: string[] = [];
    const ok = await recordActionUsage(
      deps({ appendEvent: async ({ idempotencyKey }) => { keys.push(idempotencyKey); return false; } }),
      { organizationId: 1 },
      { metric: "new_projects_per_month", quantity: 1, idempotencyKey: "project:42" },
    );
    expect(ok).toBe(false);
    expect(keys).toEqual(["reserve:project:42"]);
  });
});

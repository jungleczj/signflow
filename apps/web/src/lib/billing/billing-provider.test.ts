import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  value: null as string | null,
  fail: false,
  seenKey: null as string | null,
}));

vi.mock("../supabase/app-admin", () => ({
  createAppAdminSupabaseClient: () => ({
    from: () => ({
      select: () => ({
        eq: (_column: string, key: string) => ({
          maybeSingle: async () => {
            state.seenKey = key;
            if (state.fail) return { data: null, error: new Error("db_down") };
            return {
              data: state.value === null ? null : { value: state.value },
              error: null,
            };
          },
        }),
      }),
    }),
  }),
}));

import {
  defaultBillingMode,
  defaultPaymentProvider,
  getBillingEnvironment,
  getPaymentProvider,
  readBillingMode,
} from "./billing-provider";

describe("billing mode switch", () => {
  it("defaults to Paddle sandbox without a database override", async () => {
    state.value = null;
    state.fail = false;
    expect(await getPaymentProvider({})).toBe("paddle");
    expect(await getBillingEnvironment({})).toBe("sandbox");
  });

  it("reads provider and environment from the same allow-listed row value", async () => {
    state.fail = false;
    state.value = "creem_sandbox";
    expect(await getPaymentProvider({ BILLING_PROVIDER: "paddle" })).toBe("creem");
    expect(await getBillingEnvironment({ PADDLE_ENVIRONMENT: "live" })).toBe("sandbox");

    state.value = "paddle_live";
    expect(await getPaymentProvider({ BILLING_PROVIDER: "creem" })).toBe("paddle");
    expect(await getBillingEnvironment({ PADDLE_ENVIRONMENT: "sandbox" })).toBe("live");

    state.value = "creem_live";
    expect(await readBillingMode({})).toEqual({
      provider: "creem",
      environment: "live",
    });
  });

  it("falls back instead of accepting a malformed value", async () => {
    state.value = "creem_unknown";
    state.fail = false;
    expect(defaultPaymentProvider({ BILLING_PROVIDER: "creem" })).toBe("creem");
    expect(defaultBillingMode({ BILLING_PROVIDER: "creem", PADDLE_ENVIRONMENT: "live" })).toEqual({
      provider: "creem",
      environment: "live",
    });
    expect(await readBillingMode({ BILLING_PROVIDER: "creem", PADDLE_ENVIRONMENT: "live" })).toEqual({
      provider: "creem",
      environment: "live",
    });
  });

  it("falls back when the settings table is unavailable", async () => {
    state.value = "creem_live";
    state.fail = true;
    expect(await getPaymentProvider({})).toBe("paddle");
    expect(await getBillingEnvironment({})).toBe("sandbox");
  });

  it("queries the single billing_mode key, never the retired keys", async () => {
    state.value = null;
    state.fail = false;
    state.seenKey = null;
    await readBillingMode({});
    expect(state.seenKey).toBe("billing_mode");
  });
});

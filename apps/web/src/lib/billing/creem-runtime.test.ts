import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ environment: "sandbox" as "sandbox" | "live" }));

vi.mock("./paddle-runtime", () => ({
  getPaddleEnvironment: async () => state.environment,
}));

import { readCreemRuntimeConfig, creemApiBase } from "./creem-runtime";

describe("readCreemRuntimeConfig", () => {
  it("uses the test API base and validates the sandbox key shape", async () => {
    state.environment = "sandbox";
    const config = await readCreemRuntimeConfig({
      CREEM_SANDBOX_API_KEY: "creem_test_fake",
      CREEM_SANDBOX_WEBHOOK_SECRET: "whsec_fake",
    });
    expect(config.apiBase).toBe("https://test-api.creem.io/v1");
    expect(config.environment).toBe("sandbox");
  });

  it("fails closed when sandbox credentials are incomplete", async () => {
    state.environment = "sandbox";
    await expect(
      readCreemRuntimeConfig({ CREEM_SANDBOX_API_KEY: "creem_test_fake" }),
    ).rejects.toThrowError(
      expect.objectContaining({ code: "CREEM_SANDBOX_CONFIG_MISSING" }),
    );
    await expect(
      readCreemRuntimeConfig({
        CREEM_SANDBOX_API_KEY: "creem_live_fake",
        CREEM_SANDBOX_WEBHOOK_SECRET: "whsec_fake",
      }),
    ).rejects.toThrowError(
      expect.objectContaining({ code: "CREEM_SANDBOX_API_KEY_INVALID" }),
    );
  });

  it("never allows a test key through the live path", async () => {
    state.environment = "live";
    expect(creemApiBase("live")).toBe("https://api.creem.io/v1");
    await expect(
      readCreemRuntimeConfig({
        CREEM_LIVE_API_KEY: "creem_test_fake",
        CREEM_LIVE_WEBHOOK_SECRET: "whsec_fake",
      }),
    ).rejects.toThrowError(
      expect.objectContaining({ code: "CREEM_LIVE_API_KEY_INVALID" }),
    );
  });
});

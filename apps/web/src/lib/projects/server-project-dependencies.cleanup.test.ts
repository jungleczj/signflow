import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getClaims: vi.fn() },
    from: vi.fn(),
    rpc: vi.fn(),
  })),
}));
vi.mock("../supabase/server-secret", () => ({
  createServerSecretSupabaseClient: vi.fn(),
}));

import {
  createCleanupSessionServerDependencies,
  createMockupServerDependencies,
} from "./server-project-dependencies";

describe("Cleanup session credential capability", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows Gemini generation without an unrelated BFL credential", async () => {
    vi.stubEnv("CLEANUP_WORKER_ENABLED", "1");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("BFL_API_KEY", "");
    const dependencies = await createCleanupSessionServerDependencies();
    expect(dependencies.capability("GENERATE")).toEqual({
      available: true,
      code: "AVAILABLE",
    });
    expect(dependencies.capability("REFINE")).toEqual({
      available: true,
      code: "AVAILABLE",
    });
    const mockupDependencies = await createMockupServerDependencies();
    expect(mockupDependencies.imageCleanupCapability?.()).toEqual({
      available: true,
      code: "AVAILABLE",
    });
  });

  it("fails closed without the Gemini credential", async () => {
    vi.stubEnv("CLEANUP_WORKER_ENABLED", "1");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("BFL_API_KEY", "test-bfl-key");
    const dependencies = await createCleanupSessionServerDependencies();
    expect(dependencies.capability("GENERATE")).toEqual({
      available: false,
      code: "AI_CREDENTIAL_MISSING",
    });
  });
});

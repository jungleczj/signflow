import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { createSignedUrl, storageFrom } = vi.hoisted(() => ({
  createSignedUrl: vi.fn(),
  storageFrom: vi.fn(),
}));

vi.mock("../supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getClaims: vi.fn() },
    from: vi.fn(),
    rpc: vi.fn(),
    storage: {
      from: storageFrom.mockImplementation(() => ({ createSignedUrl })),
    },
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

  it("signs a private transformed display URL with the user-scoped Storage client", async () => {
    storageFrom.mockClear();
    createSignedUrl.mockClear();
    const signedUrl =
      "https://storage.example/storage/v1/render/image/sign/project-assets/7/image";
    createSignedUrl.mockResolvedValueOnce({
      data: { signedUrl },
      error: null,
    });
    const dependencies = await createMockupServerDependencies();

    await expect(
      dependencies.createDisplayAssetUrl?.({
        organizationId: "7",
        assetHash: "a".repeat(64),
        expiresIn: 600,
        transform: { width: 1600, quality: 82 },
      }),
    ).resolves.toBe(signedUrl);

    expect(storageFrom).toHaveBeenCalledWith("project-assets");
    expect(createSignedUrl).toHaveBeenCalledWith(
      `7/project-assets/${"a".repeat(64)}`,
      600,
      { transform: { width: 1600, quality: 82 } },
    );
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

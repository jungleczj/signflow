import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { createSignedUrl, download, storageFrom } = vi.hoisted(() => ({
  createSignedUrl: vi.fn(),
  download: vi.fn(),
  storageFrom: vi.fn(),
}));

vi.mock("../supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getClaims: vi.fn() },
    from: vi.fn(),
    rpc: vi.fn(),
    storage: {
      from: storageFrom.mockImplementation(() => ({ createSignedUrl, download })),
    },
  })),
}));
vi.mock("../supabase/server-secret", () => ({
  createServerSecretSupabaseClient: vi.fn(),
}));

import {
  createCleanupSessionServerDependencies,
  createMockupServerDependencies,
  createProjectAssetReadServerDependencies,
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

  it("reads an authorized image directly when signed URL creation fails", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const assetHash = createHash("sha256").update(bytes).digest("hex");
    createSignedUrl.mockReset();
    download.mockReset();
    createSignedUrl.mockResolvedValueOnce({
      data: null,
      error: new Error("SIGNING_UNAVAILABLE"),
    });
    download.mockResolvedValueOnce({
      data: new Blob([bytes], { type: "image/png" }),
      error: null,
    });
    const dependencies = await createProjectAssetReadServerDependencies();

    const image = await dependencies.downloadAsset?.({
      organizationId: "7",
      assetHash,
    });

    expect(image).toBeInstanceOf(Blob);
    expect(new Uint8Array(await image!.arrayBuffer())).toEqual(bytes);
    expect(download).toHaveBeenCalledWith(`7/project-assets/${assetHash}`);
  });

  it("rejects direct Storage fallback if its bytes do not match the asset hash", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    createSignedUrl.mockReset();
    download.mockReset();
    createSignedUrl.mockResolvedValueOnce({
      data: null,
      error: new Error("SIGNING_UNAVAILABLE"),
    });
    download.mockResolvedValueOnce({
      data: new Blob([bytes], { type: "image/png" }),
      error: null,
    });
    const dependencies = await createProjectAssetReadServerDependencies();

    await expect(
      dependencies.downloadAsset?.({
        organizationId: "7",
        assetHash: "a".repeat(64),
      }),
    ).rejects.toThrow("PROJECT_ASSET_HASH_INVALID");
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

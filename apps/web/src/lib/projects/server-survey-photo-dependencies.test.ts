import { beforeEach, describe, expect, it, vi } from "vitest";

const storage = vi.hoisted(() => ({
  upload: vi.fn(),
  download: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock("../supabase/server", () => ({
  createServerSupabaseClient: vi.fn(async () => ({
    auth: { getClaims: vi.fn() },
    from: vi.fn(),
    rpc: vi.fn(),
    storage: { from: vi.fn(() => storage) },
  })),
}));

import { createSurveyPhotoServerDependencies } from "./server-survey-photo-dependencies";

const objectHash = "a".repeat(64);
const objectPath = `2/project-assets/${objectHash}`;

describe("survey photo immutable storage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storage.upload.mockResolvedValue({
      data: null,
      error: { statusCode: "409", message: "The resource already exists" },
    });
    storage.createSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://storage.invalid/existing" },
      error: null,
    });
  });

  it("accepts an upload conflict only when the stored object is byte-identical", async () => {
    const bytes = Uint8Array.from([0, 1, 2, 254, 255]);
    storage.download.mockResolvedValue({
      data: new Blob([bytes]),
      error: null,
    });
    const dependencies = await createSurveyPhotoServerDependencies();

    await expect(
      dependencies.storeBytes({
        organizationId: "2",
        assetHash: objectHash,
        bytes,
        contentType: "image/jpeg",
      }),
    ).resolves.toBeUndefined();

    expect(storage.upload).toHaveBeenCalledWith(objectPath, bytes, {
      cacheControl: "31536000",
      contentType: "image/jpeg",
      upsert: false,
    });
    expect(storage.download).toHaveBeenCalledWith(objectPath);
    expect(storage.createSignedUrl).not.toHaveBeenCalled();
  });

  it("rejects an upload conflict when the stored bytes differ", async () => {
    storage.download.mockResolvedValue({
      data: new Blob([Uint8Array.from([9, 9, 9])]),
      error: null,
    });
    const dependencies = await createSurveyPhotoServerDependencies();

    await expect(
      dependencies.storeBytes({
        organizationId: "2",
        assetHash: objectHash,
        bytes: Uint8Array.from([1, 2, 3]),
        contentType: "image/jpeg",
      }),
    ).rejects.toThrow("SURVEY_PHOTO_STORAGE_CONTENT_MISMATCH");

    expect(storage.createSignedUrl).not.toHaveBeenCalled();
  });
});

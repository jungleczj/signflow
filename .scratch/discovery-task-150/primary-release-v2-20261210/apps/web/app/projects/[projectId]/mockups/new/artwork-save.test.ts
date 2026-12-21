import { describe, expect, it, vi } from "vitest";

import {
  artworkEditUploadIdentity,
  artworkCropBounds,
  artworkCropSourceUrl,
  isArtworkAssignmentConflict,
  hasPhotoArtwork,
  optimisticReplacePhotoArtwork,
  persistArtworkAndRefreshWorkspace,
  refreshArtworkAfterConflict,
  retryArtworkWorkspaceRefresh,
} from "./artwork-save";
import type { MockupWorkspace } from "../../../../../src/lib/projects/mockup-read-model";

describe("crop artwork save and workspace refresh", () => {
  it("recognizes database serialization conflicts without treating other failures as retryable", () => {
    expect(
      isArtworkAssignmentConflict(
        new Error("PROJECT_ASSET_CONFLICT (40001) · Trace trace-safe"),
      ),
    ).toBe(true);
    expect(
      isArtworkAssignmentConflict(
        new Error("PROJECT_ASSET_RECORD_FAILED (42703)"),
      ),
    ).toBe(false);
  });

  it("refreshes canonical photo artwork state after a serialization conflict", async () => {
    const workspace = {
      projectId: "41",
      organizationId: "7",
      signs: [
        {
          id: "12",
          name: "Sign 4",
          photos: [],
          measurements: [],
          artworks: [
            {
              id: "97",
              photoVersionId: "73",
              hash: "d".repeat(64),
              contentType: "image/png",
              widthPixels: 240,
              heightPixels: 120,
              createdAt: "2026-11-03T00:00:00.000Z",
              assetUrl: "/latest.png",
            },
          ],
          cleanups: [],
          concepts: [],
        },
      ],
      surveyPhotoCounts: null,
      imageCleanup: null,
    } satisfies MockupWorkspace;
    const readWorkspace = vi.fn(async () => workspace);

    const refreshed = await refreshArtworkAfterConflict(
      readWorkspace,
      "12",
      "73",
      "94",
    );

    expect(readWorkspace).toHaveBeenCalledTimes(1);
    expect(refreshed.workspace).toBe(workspace);
    expect(refreshed.artworkStillAssigned).toBe(false);
  });

  it("uses an authorized same-origin source for pixel editing and caps crop allocation", () => {
    const hash = "a".repeat(64);
    expect(
      artworkCropSourceUrl(`/api/projects/41/assets/${hash}?variant=display`),
    ).toBe(`/api/projects/41/assets/${hash}?download=1`);
    expect(artworkCropSourceUrl("/fixture-artwork.svg")).toBe(
      "/fixture-artwork.svg",
    );
    expect(() =>
      artworkCropBounds(4000, 3000, {
        x: 0,
        y: 0,
        width: 1,
        height: 1,
      }),
    ).toThrow("ARTWORK_IMAGE_TOO_LARGE");
    expect(
      artworkCropBounds(4000, 3000, {
        x: 0.25,
        y: 0.25,
        width: 0.5,
        height: 0.5,
      }),
    ).toEqual({ left: 1000, top: 750, width: 2000, height: 1500 });
  });

  it("maps fractional crop coordinates outward to include every touched source pixel", () => {
    expect(
      artworkCropBounds(11, 7, {
        x: 0.13,
        y: 0.21,
        width: 0.38,
        height: 0.44,
      }),
    ).toEqual({ left: 1, top: 1, width: 5, height: 4 });
  });

  it("derives a stable bounded idempotency key from the target, generation and bytes", async () => {
    const target = {
      projectId: "41",
      signId: "12",
      photoVersionId: "73",
      replaceArtworkVersionId: "94",
      expectedCurrentGenerationId: "805",
    };
    const first = await artworkEditUploadIdentity({
      ...target,
      file: new File(["same image bytes"], "first.png", {
        type: "image/png",
      }),
    });
    const retry = await artworkEditUploadIdentity({
      ...target,
      file: new File(["same image bytes"], "retry.png", {
        type: "image/png",
      }),
    });
    const differentBytes = await artworkEditUploadIdentity({
      ...target,
      file: new File(["different image bytes"], "other.png", {
        type: "image/png",
      }),
    });
    const differentGeneration = await artworkEditUploadIdentity({
      ...target,
      expectedCurrentGenerationId: "806",
      file: new File(["same image bytes"], "retry.png", {
        type: "image/png",
      }),
    });

    expect(first.idempotencyKey).toBe(retry.idempotencyKey);
    expect(first.contentHash).toBe(retry.contentHash);
    expect(first.idempotencyKey).not.toBe(differentBytes.idempotencyKey);
    expect(first.idempotencyKey).not.toBe(differentGeneration.idempotencyKey);
    expect(first.idempotencyKey.length).toBeLessThanOrEqual(200);
  });

  it("replaces artwork only on the selected photo in an optimistic workspace", () => {
    const oldArtwork = {
      id: "94",
      photoVersionId: "73",
      hash: "a".repeat(64),
      contentType: "image/png",
      widthPixels: 200,
      heightPixels: 100,
      createdAt: "2026-11-03T00:00:00.000Z",
      assetUrl: "/old.png",
    };
    const otherArtwork = {
      ...oldArtwork,
      id: "95",
      photoVersionId: "74",
    };
    const savedArtwork = {
      ...oldArtwork,
      id: "96",
      hash: "c".repeat(64),
      assetUrl: "blob:edited-preview",
    };
    const workspace = {
      projectId: "41",
      organizationId: "7",
      signs: [
        {
          id: "12",
          name: "Sign 4",
          photos: [],
          measurements: [],
          artworks: [oldArtwork, otherArtwork],
          cleanups: [],
          concepts: [],
        },
      ],
      surveyPhotoCounts: null,
      imageCleanup: null,
    } satisfies MockupWorkspace;

    const next = optimisticReplacePhotoArtwork(
      workspace,
      "12",
      "73",
      "94",
      savedArtwork,
    );

    expect(hasPhotoArtwork(next, "12", "73", "96")).toBe(true);
    expect(next.signs[0]?.artworks.map((artwork) => artwork.id)).toEqual([
      "95",
      "96",
    ]);
    expect(hasPhotoArtwork(next, "12", "74", "95")).toBe(true);
  });

  it("keeps a committed upload successful when the following read fails and retries only the read", async () => {
    const savedAsset = {
      assetVersionId: "96",
      assetHash: "c".repeat(64),
      contentType: "image/png",
      widthPixels: 240,
      heightPixels: 120,
    };
    const order: string[] = [];
    const upload = vi.fn(async () => {
      order.push("POST");
      return savedAsset;
    });
    const read = vi
      .fn<() => Promise<{ artworkIds: string[] }>>()
      .mockImplementationOnce(async () => {
        order.push("GET");
        throw new Error("MOCKUP_WORKSPACE_TIMEOUT");
      })
      .mockImplementationOnce(async () => {
        order.push("GET");
        return { artworkIds: ["96"] };
      });
    const onCommitted = vi.fn(() => order.push("COMMITTED"));
    const containsSavedArtwork = (
      workspace: { artworkIds: string[] },
      asset: { assetVersionId: string },
    ) => workspace.artworkIds.includes(asset.assetVersionId);

    const first = await persistArtworkAndRefreshWorkspace(
      upload,
      read,
      containsSavedArtwork,
      onCommitted,
    );

    expect(first).toEqual({
      savedAsset,
      workspace: null,
      refreshPending: true,
    });
    expect(order).toEqual(["POST", "COMMITTED", "GET"]);
    expect(onCommitted).toHaveBeenCalledWith(savedAsset);
    const refreshed = await retryArtworkWorkspaceRefresh(
      read,
      containsSavedArtwork,
      savedAsset,
    );
    expect(refreshed).toEqual({ artworkIds: ["96"] });
    expect(upload).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("does not read or claim success when the upload itself fails", async () => {
    const oldArtwork = { id: "94", photoVersionId: "73" };
    let visibleArtwork = oldArtwork;
    const upload = vi.fn(async () => {
      throw new Error("PROJECT_ASSET_UPLOAD_FAILED");
    });
    const read = vi.fn(async () => ({ artworkIds: [] }));
    const onCommitted = vi.fn(() => {
      visibleArtwork = { id: "96", photoVersionId: "73" };
    });

    await expect(
      persistArtworkAndRefreshWorkspace(upload, read, () => true, onCommitted),
    ).rejects.toThrow("PROJECT_ASSET_UPLOAD_FAILED");
    expect(read).not.toHaveBeenCalled();
    expect(onCommitted).not.toHaveBeenCalled();
    expect(visibleArtwork).toBe(oldArtwork);
  });

  it("keeps waiting when a successful GET still omits the saved assignment", async () => {
    const asset = {
      assetVersionId: "96",
      assetHash: "c".repeat(64),
      contentType: "image/png",
      widthPixels: 240,
      heightPixels: 120,
    };
    const read = vi.fn(async () => ({ artworkIds: ["94"] }));
    const contains = (
      workspace: { artworkIds: string[] },
      saved: { assetVersionId: string },
    ) => workspace.artworkIds.includes(saved.assetVersionId);

    await expect(
      retryArtworkWorkspaceRefresh(read, contains, asset),
    ).rejects.toThrow("ARTWORK_WORKSPACE_REFRESH_STALE");
  });
});

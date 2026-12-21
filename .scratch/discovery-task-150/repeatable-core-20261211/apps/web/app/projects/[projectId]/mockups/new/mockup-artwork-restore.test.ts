import { describe, expect, it } from "vitest";

import { persistArtworkAndRefreshWorkspace } from "./artwork-save";
import { uploadArtworkWithCurrentGenerationGuard } from "./mockup-editor";
import {
  uploadArtworkWithMockupRestoreReference,
  workspaceWithoutReplacedMockup,
} from "./mockup-artwork-restore";
import type { MockupWorkspace } from "../../../../../src/lib/projects/mockup-read-model";

function restoreStorage() {
  const entries = new Map<string, string>();
  return {
    entries,
    setItem: (key: string, value: string) => entries.set(key, value),
  };
}

const savedAsset = {
  assetVersionId: "96",
  assetHash: "c".repeat(64),
  contentType: "image/png",
  widthPixels: 240,
  heightPixels: 120,
};

describe("artwork replacement preserves the previous photo mockup", () => {
  it("invalidates only the replaced photo's optimistic saved pointer so a late read cannot revive it", () => {
    const summary = {
      photoVersionId: "73",
      activeCleanupVersionId: null,
      latestJobId: "805",
      latestStatus: "SUCCEEDED" as const,
      latestCreatedAt: "2026-11-11T00:00:00Z",
      currentJobId: "805",
      currentCleanupVersionId: null,
      currentAt: "2026-11-11T00:00:00Z",
      dayAsset: {
        hash: "a".repeat(64),
        contentType: "image/png",
        widthPixels: 400,
        heightPixels: 300,
        createdAt: "2026-11-11T00:00:00Z",
        assetUrl: "/saved.png",
      },
      nightAsset: null,
    };
    const otherPhoto = {
      ...summary,
      photoVersionId: "74",
      currentJobId: "806",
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
          artworks: [],
          cleanups: [],
          concepts: [],
          generatedMockups: [summary, otherPhoto],
        },
      ],
      surveyPhotoCounts: null,
      imageCleanup: null,
    } satisfies MockupWorkspace;
    const next = workspaceWithoutReplacedMockup(workspace, "12", "73", "805");
    expect(next.signs[0]?.generatedMockups?.[0]).toMatchObject({
      currentJobId: null,
      currentAt: null,
      dayAsset: null,
      nightAsset: null,
      latestJobId: "805",
    });
    expect(next.signs[0]?.generatedMockups?.[1]).toBe(otherPhoto);
    expect(workspace.signs[0]?.generatedMockups[0]?.currentJobId).toBe("805");
  });

  it.each(["replace", "append"] as const)(
    "retains the confirmed current job after a successful ordinary %s upload",
    async (mode) => {
      const storage = restoreStorage();
      const remembered: string[] = [];
      const result = await uploadArtworkWithCurrentGenerationGuard({
        file: new File(["new artwork"], "new.png", { type: "image/png" }),
        mode,
        inspectCurrentGeneration: async () => ({
          generationId: "805",
          inProgress: false,
        }),
        confirmReplacement: async () => true,
        onUpload: async (_file, _mode, generationId) => {
          const saved = await uploadArtworkWithMockupRestoreReference(
            async () => savedAsset,
            {
              photoKey: "41:12:73:original",
              generationId: generationId ?? null,
              storage,
              onArchived: (jobId) => remembered.push(jobId),
            },
          );
          return saved.assetVersionId;
        },
      });

      expect(result).toEqual({ status: "uploaded", assetId: "96" });
      expect(
        storage.entries.get(
          "signflow:mockup-generation-archived:41:12:73:original",
        ),
      ).toBe("805");
      expect(remembered).toEqual(["805"]);
    },
  );

  it("keeps the old job available when a crop upload commits but workspace refresh fails", async () => {
    const storage = restoreStorage();
    storage.entries.set(
      "signflow:mockup-generation-archived:41:12:74:original",
      "806",
    );
    const result = await persistArtworkAndRefreshWorkspace(
      () =>
        uploadArtworkWithMockupRestoreReference(async () => savedAsset, {
          photoKey: "41:12:73:original",
          generationId: "805",
          storage,
        }),
      async () => {
        throw new Error("MOCKUP_WORKSPACE_TIMEOUT");
      },
      () => false,
    );

    expect(result.refreshPending).toBe(true);
    expect([...storage.entries]).toEqual([
      ["signflow:mockup-generation-archived:41:12:74:original", "806"],
      ["signflow:mockup-generation-archived:41:12:73:original", "805"],
    ]);
  });

  it("retains the reference before waiting for workspace readback", async () => {
    const storage = restoreStorage();
    let finishRead: (() => void) | undefined;
    const readStarted = new Promise<void>((resolve) => {
      finishRead = resolve;
    });
    let releaseRead: ((value: { artworkId: string }) => void) | undefined;
    const pending = persistArtworkAndRefreshWorkspace(
      () =>
        uploadArtworkWithMockupRestoreReference(async () => savedAsset, {
          photoKey: "41:12:73:original",
          generationId: "805",
          storage,
        }),
      () => {
        finishRead?.();
        return new Promise<{ artworkId: string }>((resolve) => {
          releaseRead = resolve;
        });
      },
      (workspace) => workspace.artworkId === "96",
    );
    await readStarted;
    expect(
      storage.entries.get(
        "signflow:mockup-generation-archived:41:12:73:original",
      ),
    ).toBe("805");
    releaseRead?.({ artworkId: "96" });
    expect((await pending).refreshPending).toBe(false);
  });

  it("does not retain a job before the upload has committed or after an upload failure", async () => {
    const storage = restoreStorage();
    let failUpload: ((reason: Error) => void) | undefined;
    const upload = uploadArtworkWithMockupRestoreReference(
      () =>
        new Promise<typeof savedAsset>((_resolve, reject) => {
          failUpload = reject;
        }),
      { photoKey: "41:12:73:original", generationId: "805", storage },
    );
    const rejected = expect(upload).rejects.toThrow("UPLOAD_FAILED");
    expect(storage.entries.size).toBe(0);
    failUpload?.(new Error("UPLOAD_FAILED"));
    await rejected;
    expect(storage.entries.size).toBe(0);
  });

  it("keeps cancellation free of upload and restore-reference writes", async () => {
    const storage = restoreStorage();
    let uploads = 0;
    const result = await uploadArtworkWithCurrentGenerationGuard({
      file: new File(["new artwork"], "new.png", { type: "image/png" }),
      mode: "replace",
      inspectCurrentGeneration: async () => ({
        generationId: "805",
        inProgress: false,
      }),
      confirmReplacement: async () => false,
      onUpload: () =>
        uploadArtworkWithMockupRestoreReference(
          async () => {
            uploads += 1;
            return "96";
          },
          { photoKey: "41:12:73:original", generationId: "805", storage },
        ),
    });

    expect(result).toEqual({ status: "cancelled" });
    expect(uploads).toBe(0);
    expect(storage.entries.size).toBe(0);
  });

  it("does not invent a restore candidate for a photo without a saved mockup", async () => {
    const storage = restoreStorage();
    await uploadArtworkWithMockupRestoreReference(async () => savedAsset, {
      photoKey: "41:12:73:original",
      generationId: null,
      storage,
    });
    expect(storage.entries.size).toBe(0);
  });

  it("keeps an in-memory restore candidate when browser storage is unavailable", async () => {
    const remembered: string[] = [];
    const result = await uploadArtworkWithMockupRestoreReference(
      async () => savedAsset,
      {
        photoKey: "41:12:73:original",
        generationId: "805",
        storage: {
          setItem() {
            throw new Error("STORAGE_DISABLED");
          },
        },
        onArchived: (jobId) => remembered.push(jobId),
      },
    );
    expect(result).toBe(savedAsset);
    expect(remembered).toEqual(["805"]);
  });
});

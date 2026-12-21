import { describe, expect, it } from "vitest";

import {
  parseSurveyPhotoDetail,
  loadSurveyOverviewPhotos,
  processSurveyPhoto,
  restoreSurveyPhotoEnhancement,
  restoreSurveyPhotoSquareUp,
} from "./survey-photo-client";

describe("parseSurveyPhotoDetail", () => {
  it("keeps the stable root id separate from the current photo version", () => {
    const detail = parseSurveyPhotoDetail(
      {
        projectId: "11",
        signs: [
          {
            id: "24",
            photos: [
              {
                id: "99",
                originalPhotoVersionId: "41",
                signId: "24",
                stateVersion: 3,
                facadeDirection: "NE",
                note: "North face",
                original: { contentHash: "a".repeat(64) },
                current: { kind: "SQUARE_UP", contentHash: "b".repeat(64) },
                measurements: [
                  {
                    id: "4",
                    key: "00000000-0000-4000-8000-000000000001",
                    startX: 0.1,
                    startY: 0.2,
                    endX: 0.8,
                    endY: 0.2,
                    dimensionKind: "WIDTH",
                    realLengthInches: 120,
                    coreMeasurement: true,
                  },
                ],
              },
            ],
          },
        ],
      },
      "11",
      "41",
    );
    expect(detail.currentPhotoVersionId).toBe("99");
    expect(detail.currentProcessingKind).toBe("SQUARE_UP");
    expect(detail.currentAssetUrl).toBe(
      `/api/projects/11/assets/${"b".repeat(64)}`,
    );
    expect(detail.stateVersion).toBe(3);
    expect(detail.detail.assignedSignId).toBe("24");
    expect(detail.detail.measurements[0]).toMatchObject({
      id: "00000000-0000-4000-8000-000000000001",
      photoVersionId: "99",
      length: 120,
      unit: "IN",
    });
  });

  it("rejects an absent or malformed photo instead of treating it as empty", () => {
    expect(() =>
      parseSurveyPhotoDetail({ projectId: "11", signs: [] }, "11", "41"),
    ).toThrow("SURVEY_PHOTO_NOT_FOUND");
  });

  it("compares the current enhancement with its immediate Square Up source", () => {
    const detail = parseSurveyPhotoDetail(
      {
        projectId: "11",
        signs: [
          {
            id: "24",
            photos: [
              {
                id: "99",
                originalPhotoVersionId: "41",
                signId: "24",
                stateVersion: 3,
                facadeDirection: null,
                note: "",
                original: { contentHash: "a".repeat(64) },
                current: { contentHash: "c".repeat(64) },
                enhancementComparison: {
                  beforeContentHash: "b".repeat(64),
                  afterContentHash: "c".repeat(64),
                },
                measurements: [],
              },
            ],
          },
        ],
      },
      "11",
      "41",
    );
    expect(detail.enhancementComparison).toEqual({
      beforeAssetUrl: `/api/projects/11/assets/${"b".repeat(64)}`,
      afterAssetUrl: `/api/projects/11/assets/${"c".repeat(64)}`,
    });
  });

  it("does not offer comparison for an original or Square Up current version", () => {
    const detail = parseSurveyPhotoDetail(
      {
        projectId: "11",
        signs: [
          {
            id: "24",
            photos: [
              {
                id: "99",
                originalPhotoVersionId: "41",
                signId: "24",
                stateVersion: 3,
                facadeDirection: null,
                note: "",
                original: { contentHash: "a".repeat(64) },
                current: { contentHash: "b".repeat(64) },
                enhancementComparison: null,
                measurements: [],
              },
            ],
          },
        ],
      },
      "11",
      "41",
    );
    expect(detail.enhancementComparison).toBeNull();
  });

  it("posts a restore command with the stable root photo id and expected version", async () => {
    const requests: Array<{ url: string; init: RequestInit }> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      requests.push({ url: String(url), init: init ?? {} });
      return Response.json({ result: { stateVersion: 4 } });
    }) as typeof fetch;
    try {
      await restoreSurveyPhotoEnhancement("11", "41", 3, "restore-intent-1");
      expect(requests).toHaveLength(1);
      expect(requests[0].url).toBe("/api/projects/11/survey-photos/41");
      expect(JSON.parse(String(requests[0].init.body))).toEqual({
        expectedVersion: 3,
        action: "RESTORE_ENHANCEMENT",
        input: {},
      });
      expect(new Headers(requests[0].init.headers).get("idempotency-key")).toBe(
        "restore-intent-1",
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("posts Square Up/Crop restore with the root photo id and stable intent key", async () => {
    const requests: Array<{ url: string; init: RequestInit }> = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      requests.push({ url: String(url), init: init ?? {} });
      return Response.json({ result: { stateVersion: 4 } });
    }) as typeof fetch;
    try {
      await restoreSurveyPhotoSquareUp(
        "11",
        "41",
        3,
        "restore-square-intent-1",
      );
      expect(requests).toHaveLength(1);
      expect(requests[0].url).toBe("/api/projects/11/survey-photos/41");
      expect(JSON.parse(String(requests[0].init.body))).toEqual({
        expectedVersion: 3,
        action: "RESTORE_SQUARE_UP",
        input: {},
      });
      expect(new Headers(requests[0].init.headers).get("idempotency-key")).toBe(
        "restore-square-intent-1",
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("reuses an intent idempotency key when Process is retried after an unknown response", async () => {
    const requests: RequestInit[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (
      _url: string | URL | Request,
      init?: RequestInit,
    ) => {
      requests.push(init ?? {});
      return Response.json({ result: { stateVersion: 4 } });
    }) as typeof fetch;
    try {
      const input = { operation: "ENHANCE" } as const;
      await processSurveyPhoto("11", "41", 3, input, "photo-enhance-intent-1");
      await processSurveyPhoto("11", "41", 3, input, "photo-enhance-intent-1");

      expect(requests).toHaveLength(2);
      expect(
        requests.map((request) =>
          new Headers(request.headers).get("idempotency-key"),
        ),
      ).toEqual(["photo-enhance-intent-1", "photo-enhance-intent-1"]);
      expect(requests[0].body).toBe(requests[1].body);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe("loadSurveyOverviewPhotos", () => {
  it("reads all active roots from one current, project-scoped snapshot", async () => {
    const original = globalThis.fetch;
    const reads: string[] = [];
    const photo = (id: string) => ({
      id,
      originalPhotoVersionId: id,
      signId: "24",
      stateVersion: 2,
      original: { contentHash: "a".repeat(64) },
      current: { contentHash: "b".repeat(64) },
      note: "",
      measurements: [],
    });
    globalThis.fetch = async (request) => {
      reads.push(String(request));
      return Response.json({
        workspace: { projectId: "11", signs: [{ photos: [photo("42"), photo("41")] }] },
      });
    };
    try {
      expect(await loadSurveyOverviewPhotos("11", [])).toEqual({});
      const details = await loadSurveyOverviewPhotos("11", ["41", "42"]);
      expect(reads).toEqual(["/api/projects/11/survey-photos/41"]);
      expect(details["41"]?.currentPhotoVersionId).toBe("41");
      expect(details["42"]?.currentPhotoVersionId).toBe("42");
      await expect(loadSurveyOverviewPhotos("12", ["41"])).rejects.toThrow("SURVEY_PHOTO_INVALID");
      await expect(loadSurveyOverviewPhotos("11", ["41", "43"])).rejects.toThrow("SURVEY_PHOTO_NOT_FOUND");
    } finally {
      globalThis.fetch = original;
    }
  });
});

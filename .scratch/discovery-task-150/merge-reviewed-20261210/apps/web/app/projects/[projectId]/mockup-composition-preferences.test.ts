import { describe, expect, it } from "vitest";
import {
  DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
  mockupCompositionStorageKey,
  persistMockupCompositionUpdate,
  persistMockupColorUpdate,
  restoreMockupCompositionPreferences,
} from "./mockup-composition-preferences";

describe("composition preference persistence", () => {
  it("isolates each photo's Composition draft while preserving the project setting key", () => {
    expect(mockupCompositionStorageKey("11")).toBe(
      "signflow:mockup-composition:11",
    );
    expect(
      mockupCompositionStorageKey("11", {
        signId: "39",
        photoVersionId: "19",
      }),
    ).toBe("signflow:mockup-composition:11:39:19");
    expect(
      mockupCompositionStorageKey("11", {
        signId: "40",
        photoVersionId: "20",
      }),
    ).not.toBe(
      mockupCompositionStorageKey("11", {
        signId: "39",
        photoVersionId: "19",
      }),
    );
  });

  it("uses the existing project draft as the initial fallback until a photo has its own draft", () => {
    const legacy = JSON.stringify({
      material: "Aluminum",
      faceColor: "#123456",
    });
    expect(
      restoreMockupCompositionPreferences(
        null,
        legacy,
        DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      ),
    ).toEqual({
      preferences: {
        ...DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
        material: "Aluminum",
        faceColor: "#123456",
      },
      hasPhotoPreferences: false,
    });
  });

  it("prefers a saved photo draft over the legacy project-wide draft", () => {
    expect(
      restoreMockupCompositionPreferences(
        JSON.stringify({ material: "Polycarbonate" }),
        JSON.stringify({ material: "Aluminum" }),
        DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      ),
    ).toEqual({
      preferences: {
        ...DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
        material: "Polycarbonate",
      },
      hasPhotoPreferences: true,
    });
  });

  it("restores each photo's independent draft after an A-to-B-to-A switch", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    const photoA = mockupCompositionStorageKey("11", {
      signId: "39",
      photoVersionId: "19",
    });
    const photoB = mockupCompositionStorageKey("11", {
      signId: "39",
      photoVersionId: "20",
    });

    persistMockupCompositionUpdate(
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      photoA,
      "material",
      "Aluminum",
      storage,
    );
    persistMockupCompositionUpdate(
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      photoA,
      "nightView",
      false,
      storage,
    );
    persistMockupCompositionUpdate(
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      photoB,
      "material",
      "Polycarbonate",
      storage,
    );
    persistMockupCompositionUpdate(
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      photoB,
      "nightView",
      true,
      storage,
    );

    expect(
      restoreMockupCompositionPreferences(
        storage.getItem(photoA),
        null,
        DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      ).preferences,
    ).toMatchObject({ material: "Aluminum", nightView: false });
    expect(
      restoreMockupCompositionPreferences(
        storage.getItem(photoB),
        null,
        DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      ).preferences,
    ).toMatchObject({ material: "Polycarbonate", nightView: true });
  });

  it("switches the selected color source to custom when a swatch is edited", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    const key = "signflow:mockup-composition:11";
    const updated = persistMockupColorUpdate(
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      key,
      "faceSource",
      "faceColor",
      "#7B2B9A",
      storage,
    );

    expect(updated).toMatchObject({
      faceSource: "CUSTOM",
      faceColor: "#7B2B9A",
    });
    expect(JSON.parse(storage.getItem(key) ?? "{}")).toMatchObject({
      faceSource: "CUSTOM",
      faceColor: "#7B2B9A",
    });
  });

  it("writes the latest Night View selection before the next Generate read", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    const key = "signflow:mockup-composition:11";
    const current = DEFAULT_MOCKUP_COMPOSITION_PREFERENCES;

    const updated = persistMockupCompositionUpdate(
      current,
      key,
      "nightView",
      false,
      storage,
    );

    expect(updated.nightView).toBe(false);
    expect(JSON.parse(storage.getItem(key) ?? "{}").nightView).toBe(false);
  });

  it("coalesces updates from two cards even when the second holds stale state", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, value);
      },
    };
    const key = "signflow:mockup-composition:11";
    storage.setItem(key, JSON.stringify({ material: "Metal" }));

    const first = persistMockupCompositionUpdate(
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      key,
      "nightView",
      false,
      storage,
    );
    const second = persistMockupCompositionUpdate(
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      key,
      "faceColor",
      "#123456",
      storage,
    );

    expect(first.nightView).toBe(false);
    expect(second).toMatchObject({
      material: "Metal",
      nightView: false,
      faceColor: "#123456",
    });
    expect(JSON.parse(storage.getItem(key) ?? "{}")).toMatchObject(second);
  });

  it("keeps the new choice in memory when browser storage rejects writes", () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("Storage unavailable");
      },
    };

    const updated = persistMockupCompositionUpdate(
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
      "signflow:mockup-composition:11",
      "nightView",
      false,
      storage,
    );

    expect(updated.nightView).toBe(false);
  });
});

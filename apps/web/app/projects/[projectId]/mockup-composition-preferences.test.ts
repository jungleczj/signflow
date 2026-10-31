import { describe, expect, it } from "vitest";
import {
  DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
  persistMockupCompositionUpdate,
  persistMockupColorUpdate,
} from "./mockup-composition-preferences";

describe("composition preference persistence", () => {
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

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  PHOTO_SCENE_CLASSIFICATION_PROMPT,
  NIGHT_TO_DAY_SCENE_PROMPT,
} from "./mockup-scene-prompts";

describe("shared photo scene prompts", () => {
  it("classifies the original scene using ambient evidence instead of storefront brightness alone", () => {
    const prompt = PHOTO_SCENE_CLASSIFICATION_PROMPT;
    for (const rule of [
      "ORIGINAL uploaded",
      "dusk and twilight",
      "dominant exterior light source",
      "not classify by counting lamps alone",
      "No sky needs to be visible",
      "confidence",
    ])
      expect(prompt).toContain(rule);
  });
  it("relights the entire NIGHT scene before the sign-only stage", () => {
    const prompt = NIGHT_TO_DAY_SCENE_PROMPT;
    for (const rule of [
      "including through the windows",
      "Switch OFF every artificial light",
      "formerly dark areas",
      "dark painted architectural surfaces dark",
      "Do not add the new 3D sign",
      "original aspect ratio",
      "object positions stay intact",
    ])
      expect(prompt).toContain(rule);
  });
  it("is actually used by classification and rendering, without image-specific identifiers", () => {
    const classifier = readFileSync(
      new URL("./photo-scene-classification.ts", import.meta.url),
      "utf8",
    );
    const worker = readFileSync(
      new URL("./mockup-generation-worker.ts", import.meta.url),
      "utf8",
    );
    expect(classifier).toContain("text: PHOTO_SCENE_CLASSIFICATION_PROMPT");
    expect(worker).toContain("prompt: NIGHT_TO_DAY_SCENE_PROMPT");
    for (const prompt of [
      PHOTO_SCENE_CLASSIFICATION_PROMPT,
      NIGHT_TO_DAY_SCENE_PROMPT,
    ])
      expect(prompt).not.toMatch(
        /TestMuAI|signId|photoVersionId|projectId|#[0-9a-f]{6}|1536|1024/i,
      );
  });
});

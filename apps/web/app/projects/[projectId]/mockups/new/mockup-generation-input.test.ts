import { expect, it } from "vitest";

import {
  artworkPlacementFromSavedGeneration,
  generationIdempotencyKey,
  generationPlacementForArtwork,
  generationSpecFromPreferences,
} from "./mockup-generation-input";

it("freezes selected face, return and light colors without example defaults", () => {
  const spec = generationSpecFromPreferences({
    signType: "Channel Letters",
    material: "Aluminum",
    mount: "Flush Mount",
    lighting: "Halo",
    faceEnabled: true,
    faceSource: "CUSTOM",
    faceColor: "#7b2b9a",
    returnEnabled: true,
    returnSource: "CUSTOM",
    returnColor: "#141414",
    ledEnabled: true,
    ledSource: "CUSTOM",
    ledColor: "#bb88ee",
  });
  expect(spec).toMatchObject({
    signType: "Channel Letters",
    material: "Aluminum",
    lighting: "Halo",
    face: { enabled: true, color: { source: "CUSTOM", srgb: "#7B2B9A" } },
    return: { enabled: true, color: { source: "CUSTOM", srgb: "#141414" } },
    led: { enabled: true, color: { source: "CUSTOM", srgb: "#BB88EE" } },
  });
});

it("honors the LED switch and refuses to invent a backer color", () => {
  expect(
    generationSpecFromPreferences({ lighting: "Halo", ledEnabled: false }),
  ).toMatchObject({ lighting: "Non-illuminated", led: { enabled: false } });
  expect(() =>
    generationSpecFromPreferences({ mount: "Backer Mount" }),
  ).toThrow("MOCKUP_BACKER_SPEC_REQUIRED");
});

it("uses the edited artwork footprint and rejects invalid saved geometry", () => {
  expect(
    generationPlacementForArtwork(
      { "13": { x: 0.42, y: 0.3, width: 0.55 } },
      "13",
    ),
  ).toEqual({
    centerX: 0.42,
    centerY: 0.3,
    widthRatio: 0.55,
    rotationDegrees: 0,
  });
  expect(() =>
    generationPlacementForArtwork(
      { "13": { x: 2, y: 0.3, width: 0.55 } },
      "13",
    ),
  ).toThrow("MOCKUP_PLACEMENT_INVALID");
});

it("maps saved generation geometry back to the adjustment frame", () => {
  expect(
    artworkPlacementFromSavedGeneration({
      centerX: 0.63,
      centerY: 0.41,
      widthRatio: 0.52,
      rotationDegrees: 0,
    }),
  ).toEqual({ x: 0.63, y: 0.41, width: 0.52 });
  expect(artworkPlacementFromSavedGeneration(null)).toBeNull();
});

it("replays the same selected photo and settings without a second paid job", async () => {
  const draft = {
    projectId: "11",
    signId: "39",
    photoVersionId: "19",
    cleanupVersionId: "22",
    artworkVersionId: "13",
    spec: generationSpecFromPreferences({}),
    placement: generationPlacementForArtwork({}, "13"),
    nightView: true,
  };
  const first = await generationIdempotencyKey(draft);
  expect(first).toMatch(/^mockup-[0-9a-f]{64}$/);
  expect(await generationIdempotencyKey({ ...draft })).toBe(first);
  expect(await generationIdempotencyKey({ ...draft, signId: "40" })).not.toBe(
    first,
  );
  expect(
    await generationIdempotencyKey({ ...draft, photoVersionId: "20" }),
  ).not.toBe(first);
  expect(
    await generationIdempotencyKey({ ...draft, artworkVersionId: "14" }),
  ).not.toBe(first);
  expect(
    await generationIdempotencyKey({
      ...draft,
      placement: { ...draft.placement, centerX: 0.6 },
    }),
  ).not.toBe(first);
});

it("creates a new idempotency key when the actual DAY/NIGHT prompt changes", async () => {
  const draft = {
    projectId: "11",
    signId: "39",
    photoVersionId: "20",
    cleanupVersionId: "14",
    artworkVersionId: "1",
    spec: generationSpecFromPreferences({}),
    placement: generationPlacementForArtwork({}, "1"),
    nightView: true,
  };
  const firstPrompts = {
    dayPrompt: "DAY prompt revision 1",
    nightPrompt: "NIGHT prompt revision 1",
  };
  const updatedPrompts = {
    dayPrompt: "DAY prompt revision 2",
    nightPrompt: "NIGHT prompt revision 2",
  };
  const firstKey = await generationIdempotencyKey(draft, firstPrompts);

  expect(await generationIdempotencyKey(draft, firstPrompts)).toBe(firstKey);
  expect(await generationIdempotencyKey(draft, updatedPrompts)).not.toBe(
    firstKey,
  );
});

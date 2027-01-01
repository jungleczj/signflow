import { expect, it } from "vitest";

import {
  artworkPlacementFromSavedGeneration,
  compositionPreferencesFromSavedGeneration,
  generationIdempotencyKey,
  generationNightViewForPhoto,
  generationPlacementForArtwork,
  generationSpecFromPreferences,
  savedGenerationPreviewMode,
} from "./mockup-generation-input";

it("restores the selected photo's frozen Composition parameters from its saved job", () => {
  const spec = generationSpecFromPreferences({
    signType: "Dimensional Letters",
    lighting: "Front-lit",
    mount: "Raceway Mount",
    material: "Polycarbonate",
    faceEnabled: true,
    faceSource: "CUSTOM",
    faceColor: "#123456",
    returnEnabled: true,
    returnSource: "ARTWORK",
    ledEnabled: true,
    ledSource: "CUSTOM",
    ledColor: "#654321",
  });
  expect(compositionPreferencesFromSavedGeneration(spec, false)).toMatchObject({
    signType: "Dimensional Letters",
    lighting: "Front-lit",
    mount: "Raceway Mount",
    material: "Polycarbonate",
    faceEnabled: true,
    faceSource: "CUSTOM",
    faceColor: "#123456",
    returnEnabled: true,
    returnSource: "ARTWORK",
    ledEnabled: true,
    ledSource: "CUSTOM",
    ledColor: "#654321",
    nightView: false,
  });
});

it("honors explicit DAY-only generation while preserving legacy NIGHT when unset", () => {
  expect(
    generationNightViewForPhoto({ nightView: false }, "/saved/night.png"),
  ).toBe(false);
  expect(generationNightViewForPhoto({}, "/saved/night.png")).toBe(true);
});

it("defaults a saved photo with a NIGHT render to that render's frozen view choice", () => {
  expect(savedGenerationPreviewMode(true, true)).toBe("NIGHT");
  expect(savedGenerationPreviewMode(true, false)).toBe("DAY");
  expect(savedGenerationPreviewMode(true, undefined)).toBe("DAY");
  expect(savedGenerationPreviewMode(false, true)).toBe("DAY");
});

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

it("honors the LED switch and defaults Backer Mount to the selected artwork", () => {
  expect(
    generationSpecFromPreferences({ lighting: "Halo", ledEnabled: false }),
  ).toMatchObject({ lighting: "Non-illuminated", led: { enabled: false } });
  expect(
    generationSpecFromPreferences({
      mount: "Backer Mount",
      material: "Acrylic",
    }),
  ).toMatchObject({
    mounting: "Backer Mount",
    material: "Acrylic",
    backer: {
      enabled: true,
      material: "Acrylic",
      color: { source: "ARTWORK" },
    },
  });
});

it("uses a normalized custom backer color and rejects malformed custom colors", () => {
  expect(
    generationSpecFromPreferences({
      mount: "Backer Mount",
      material: "Aluminum",
      backerSource: "CUSTOM",
      backerColor: "#345aBc",
    }),
  ).toMatchObject({
    backer: {
      enabled: true,
      material: "Aluminum",
      color: { source: "CUSTOM", srgb: "#345ABC" },
    },
  });
  expect(() =>
    generationSpecFromPreferences({
      mount: "Backer Mount",
      backerSource: "CUSTOM",
      backerColor: "blue",
    }),
  ).toThrow("MOCKUP_COLOR_INVALID");
});

it("keeps backer disabled for mounts that do not use one", () => {
  expect(
    generationSpecFromPreferences({
      mount: "Flush Mount",
      backerSource: "CUSTOM",
      backerColor: "#123456",
    }),
  ).toMatchObject({ mounting: "Flush Mount", backer: { enabled: false } });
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

it("regenerates the saved face at its confirmed size even with missing or stale browser placement", () => {
  const placement = {
    centerX: 0.2088098497423848,
    centerY: 0.203359955652281,
    widthRatio: 0.10241477753927367,
    rotationDegrees: 0,
  };
  const saved = { artworkVersionId: "31", placement };
  const stale = { "31": { x: 0.5, y: 0.35, width: 0.62 } };
  for (const draft of [null, stale]) {
    expect(generationPlacementForArtwork(draft, "31", saved)).toEqual(
      placement,
    );
  }
  // A new sibling and an explicit adjustment still use the editable canvas.
  const edit = { x: 0.7, y: 0.2, width: 0.15 };
  const expected = {
    centerX: 0.7,
    centerY: 0.2,
    widthRatio: 0.15,
    rotationDegrees: 0,
  };
  expect(generationPlacementForArtwork({ "32": edit }, "32", saved)).toEqual(
    expected,
  );
  expect(generationPlacementForArtwork({ "31": edit }, "31")).toEqual(expected);
});

it("chooses each archived layer's placement, never the composite canvas or its visible crop", () => {
  const canvas = {
    centerX: 0.5,
    centerY: 0.5,
    widthRatio: 1,
    rotationDegrees: 0,
  };
  const artwork = {
    centerX: 0.27,
    centerY: 0.2,
    widthRatio: 0.12,
    heightRatio: 0.14,
    rotationDegrees: 4,
  };
  const text = { ...artwork, centerX: 0.6, rotationDegrees: 0 };
  const saved = {
    artworkVersionId: "77",
    placement: canvas,
    cardElements: [
      {
        kind: "artwork" as const,
        id: "31",
        artworkVersionId: "31",
        placement: artwork,
      },
      {
        kind: "text" as const,
        id: "31",
        artworkVersionId: "77",
        placement: text,
      },
    ],
  };
  expect(generationPlacementForArtwork(null, "31", saved)).toEqual(artwork);
  expect(generationPlacementForArtwork(null, "text-line:31", saved)).toEqual(
    text,
  );
  expect(generationPlacementForArtwork(null, "77", saved)).not.toEqual(canvas);
});

it("preserves an optional normalized photo-height bound without inventing rotation", () => {
  expect(
    generationPlacementForArtwork(
      { "13": { x: 0.5, y: 0.4, width: 0.6, heightRatio: 0.2 } },
      "13",
    ),
  ).toEqual({
    centerX: 0.5,
    centerY: 0.4,
    widthRatio: 0.6,
    heightRatio: 0.2,
    rotationDegrees: 0,
  });
  for (const heightRatio of [0, -0.1, 1.1, NaN, "0.2"]) {
    expect(() =>
      generationPlacementForArtwork({ "13": { heightRatio } }, "13"),
    ).toThrow("MOCKUP_PLACEMENT_INVALID");
  }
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

it("creates a fresh attempt key when the same selected photo and settings are retried", async () => {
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
  const firstAttempt = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
  const retryAttempt = "f1e2d3c4b5a697887766554433221100";
  const first = await generationIdempotencyKey(draft, undefined, firstAttempt);
  const retry = await generationIdempotencyKey(draft, undefined, retryAttempt);
  expect(first).toMatch(/^mockup-[0-9a-f]{64}-[0-9a-f]{32}$/);
  expect(retry).toMatch(/^mockup-[0-9a-f]{64}-[0-9a-f]{32}$/);
  expect(retry).not.toBe(first);
  expect(
    await generationIdempotencyKey({ ...draft }, undefined, firstAttempt),
  ).toBe(first);
  expect(
    await generationIdempotencyKey(
      { ...draft, signId: "40" },
      undefined,
      firstAttempt,
    ),
  ).not.toBe(first);
  const rawPhotoKey = await generationIdempotencyKey(
    {
      ...draft,
      cleanupVersionId: null,
    },
    undefined,
    firstAttempt,
  );
  expect(rawPhotoKey).toMatch(/^mockup-[0-9a-f]{64}-[0-9a-f]{32}$/);
  expect(rawPhotoKey).not.toBe(first);
  expect(
    await generationIdempotencyKey(
      { ...draft, photoVersionId: "20" },
      undefined,
      firstAttempt,
    ),
  ).not.toBe(first);
  expect(
    await generationIdempotencyKey(
      { ...draft, artworkVersionId: "14" },
      undefined,
      firstAttempt,
    ),
  ).not.toBe(first);
  expect(
    await generationIdempotencyKey(
      {
        ...draft,
        placement: { ...draft.placement, centerX: 0.6 },
      },
      undefined,
      firstAttempt,
    ),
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
  const attemptId = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
  const firstKey = await generationIdempotencyKey(
    draft,
    firstPrompts,
    attemptId,
  );

  expect(await generationIdempotencyKey(draft, firstPrompts, attemptId)).toBe(
    firstKey,
  );
  expect(
    await generationIdempotencyKey(draft, updatedPrompts, attemptId),
  ).not.toBe(firstKey);
});

it("creates a new idempotency key when a selected sign attribute changes", async () => {
  const draft = {
    projectId: "11",
    signId: "39",
    photoVersionId: "20",
    cleanupVersionId: "14",
    artworkVersionId: "1",
    spec: generationSpecFromPreferences({
      faceEnabled: true,
      faceSource: "CUSTOM",
      faceColor: "#123456",
    }),
    placement: generationPlacementForArtwork({}, "1"),
    nightView: true,
  };
  const attemptId = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
  const firstKey = await generationIdempotencyKey(draft, undefined, attemptId);
  const changedColorKey = await generationIdempotencyKey(
    {
      ...draft,
      spec: generationSpecFromPreferences({
        faceEnabled: true,
        faceSource: "CUSTOM",
        faceColor: "#654321",
      }),
    },
    undefined,
    attemptId,
  );

  expect(changedColorKey).not.toBe(firstKey);
});

it("restores only the active film or channel support from the frozen input", () => {
  const film = {
    material: "frosted",
    color: "#C5D2DF",
    width: 170,
    height: 140,
  };
  const support = {
    mount: "Backer Mount",
    color: "#345678",
    width: 126,
    height: 121,
  };
  const windowSpec = generationSpecFromPreferences({
    signType: "Window Graphics (Beta)",
    lighting: "Non-illuminated",
    film,
    support,
  });
  expect(windowSpec.support).toBeUndefined();
  const savedFilm = compositionPreferencesFromSavedGeneration(
    windowSpec,
    false,
  );
  expect(savedFilm.film).toEqual(film);
  expect(generationSpecFromPreferences(savedFilm)).toEqual(windowSpec);
  const letters = generationSpecFromPreferences({
    ...savedFilm,
    signType: "Channel Letters",
    mount: "Backer Mount",
    support,
  });
  expect(letters.film).toBeUndefined();
  expect(letters.backer).toMatchObject({
    enabled: true,
    color: { source: "CUSTOM", srgb: support.color },
  });
  const savedBacker = compositionPreferencesFromSavedGeneration(letters, true);
  expect(savedBacker.support).toEqual(support);
  expect(generationSpecFromPreferences(savedBacker)).toEqual(letters);
  const flush = generationSpecFromPreferences({
    ...savedBacker,
    mount: "Flush Mount",
  });
  expect(flush.support).toBeUndefined();
  expect(flush.backer.enabled).toBe(false);
});

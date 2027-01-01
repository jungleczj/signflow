import * as React from "react";
import { afterEach, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({
  slots: [] as Array<
    | { kind: "state"; value: unknown }
    | { kind: "ref"; value: { current: unknown } }
    | { kind: "effect"; deps: readonly unknown[] | undefined }
    | undefined
  >,
  index: 0,
  pending: [] as Array<() => void>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    // These isolated cards render outside the canvas NightRequest provider.
    useContext: () => null,
    useMemo: <T,>(factory: () => T) => factory(),
    useState: (initial: unknown) => {
      const index = hooks.index++;
      let slot = hooks.slots[index];
      if (!slot) {
        slot = {
          kind: "state",
          value:
            typeof initial === "function"
              ? (initial as () => unknown)()
              : initial,
        };
        hooks.slots[index] = slot;
      }
      if (slot.kind !== "state") throw new Error("TEST_HOOK_ORDER_INVALID");
      return [
        slot.value,
        (next: unknown) => {
          slot!.value =
            typeof next === "function"
              ? (next as (current: unknown) => unknown)(slot!.value)
              : next;
        },
      ];
    },
    useCallback: <T extends (...args: never[]) => unknown>(callback: T) =>
      callback,
    useId: () => "mockup-composition-test-id",
    useRef: (initial: unknown) => {
      const index = hooks.index++;
      let slot = hooks.slots[index];
      if (!slot) {
        slot = { kind: "ref", value: { current: initial } };
        hooks.slots[index] = slot;
      }
      if (slot.kind !== "ref") throw new Error("TEST_HOOK_ORDER_INVALID");
      return slot.value;
    },
    useEffect: (effect: () => void, deps?: readonly unknown[]) => {
      const index = hooks.index++;
      const previous = hooks.slots[index];
      const changed =
        previous?.kind !== "effect" ||
        deps === undefined ||
        previous.deps === undefined ||
        deps.length !== previous.deps.length ||
        deps.some(
          (value, depIndex) => !Object.is(value, previous.deps?.[depIndex]),
        );
      hooks.slots[index] = { kind: "effect", deps };
      if (changed) hooks.pending.push(effect);
    },
  };
});

import {
  MockupCompositionPanel,
  MockupNightViewCard,
  loadMockupPreviewFromCache,
  savedCompositionForPhoto,
} from "./mockups/new/mockup-editor";
import { createMockupGenerationPreviewCache } from "./mockups/new/mockup-generation-preview-cache";
import { ProjectMockupComposition } from "./project-mockup-composition";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const artwork = {
  id: "12",
  photoVersionId: "19",
  hash: "a".repeat(64),
  contentType: "image/svg+xml",
  widthPixels: 200,
  heightPixels: 80,
  createdAt: "2026-11-01T00:00:00.000Z",
  assetUrl: "/fixture-artwork.svg",
};

function createStorage() {
  const entries = new Map<string, string>();
  const writes: Array<readonly [string, string]> = [];
  return {
    entries,
    writes,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
      writes.push([key, value]);
    },
  };
}

function baseProps(photoVersionId = "19", artworks = [artwork]) {
  return {
    projectId: "41",
    signId: "7",
    photoVersionId,
    signName: "Fixture Sign",
    artworks,
    signType: null,
    faceColor: "#F4F0E6",
    onFaceColorChange: () => {},
    raceway: false,
    onRacewayChange: () => {},
    nightView: true,
    onNightViewChange: () => {},
    busy: false,
    onUpload: async () => null,
    onGenerate: () => {},
  };
}

function renderComponent(props: ReturnType<typeof baseProps>) {
  hooks.index = 0;
  hooks.pending = [];
  return ProjectMockupComposition(props);
}

function runEffects() {
  const effects = hooks.pending;
  hooks.pending = [];
  for (const effect of effects) effect();
}

function findElement(
  node: unknown,
  predicate: (element: {
    type: unknown;
    props: Record<string, unknown>;
  }) => boolean,
): { type: unknown; props: Record<string, unknown> } | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  const element = node as { type?: unknown; props?: Record<string, unknown> };
  if (
    element.props &&
    predicate(element as { type: unknown; props: Record<string, unknown> })
  )
    return element as { type: unknown; props: Record<string, unknown> };
  return findElement(element.props?.children, predicate);
}

afterEach(() => {
  vi.unstubAllGlobals();
  hooks.slots = [];
  hooks.index = 0;
  hooks.pending = [];
});

it("preserves a manual Composition collapse when an ordinary photo is selected", () => {
  const storage = createStorage();
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("document", {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  });
  const expansion = { value: true };
  const panelProps = (photoVersionId: string) =>
    ({
      projectId: "41",
      signId: "7",
      photoVersionId,
      signName: "Fixture Sign",
      artworks: [],
      busy: false,
      uploadError: null,
      onUpload: async () => null,
      expanded: expansion.value,
      onExpandedChange: (value: boolean) => {
        expansion.value = value;
      },
    }) as unknown as Parameters<typeof MockupCompositionPanel>[0];
  const renderPanel = (photoVersionId: string) => {
    hooks.index = 0;
    hooks.pending = [];
    const tree = MockupCompositionPanel(panelProps(photoVersionId));
    runEffects();
    return tree;
  };

  let tree = renderPanel("19");
  let toggle = findElement(
    tree,
    (element) => typeof element.props["aria-expanded"] === "boolean",
  );
  expect(toggle?.props["aria-expanded"]).toBe(true);
  (toggle?.props.onClick as () => void)();
  expect(expansion.value).toBe(false);

  hooks.slots = [];
  tree = renderPanel("20");
  toggle = findElement(
    tree,
    (element) => typeof element.props["aria-expanded"] === "boolean",
  );
  expect(toggle?.props["aria-expanded"]).toBe(false);
});

it("requests Composition expansion when a saved generation is selected", () => {
  const storage = createStorage();
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("document", {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  });
  const expandedValues: boolean[] = [];
  let expanded = false;
  const props = () =>
    ({
      projectId: "41",
      signId: "7",
      photoVersionId: "20",
      signName: "Fixture Sign",
      artworks: [artwork],
      busy: false,
      uploadError: null,
      onUpload: async () => null,
      expanded,
      onExpandedChange: (value: boolean) => {
        expandedValues.push(value);
        expanded = value;
      },
      savedComposition: {
        generationId: "31",
        spec: {
          signType: "Channel Letters" as const,
          fabrication: "Fabricate only the selected sign construction",
          material: "Acrylic" as const,
          mounting: "Flush Mount" as const,
          lighting: "Halo" as const,
          face: { enabled: false, color: { source: "ARTWORK" as const } },
          return: { enabled: false, color: { source: "ARTWORK" as const } },
          led: { enabled: false, color: { source: "ARTWORK" as const } },
          backer: { enabled: false as const },
        },
        nightView: false,
        artworkVersionId: artwork.id,
      },
    }) as unknown as Parameters<typeof MockupCompositionPanel>[0];

  hooks.slots = [];
  hooks.index = 0;
  hooks.pending = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    hooks.index = 0;
    MockupCompositionPanel(props());
    runEffects();
  }
  expect(expandedValues).toContain(true);
  hooks.index = 0;
  const tree = MockupCompositionPanel(props());
  const toggle = findElement(
    tree,
    (element) => typeof element.props["aria-expanded"] === "boolean",
  );
  expect(toggle?.props["aria-expanded"]).toBe(true);
});

it("restores and expands saved Composition before the selected photo preview finishes decoding", async () => {
  const storage = createStorage();
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("document", {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  });

  const cache = createMockupGenerationPreviewCache();
  const cacheKey = {
    projectId: "41",
    signId: "7",
    photoVersionId: "20",
    jobId: "31",
    cleanupVersionId: "14",
  };
  const job = {
    id: "31",
    status: "SUCCEEDED" as const,
    cleanupVersionId: "14",
    dayUrl: "/saved/day.webp",
    nightUrl: null,
    spec: {
      signType: "Channel Letters" as const,
      fabrication: "Fabricate only the selected sign construction",
      material: "Aluminum" as const,
      mounting: "Flush Mount" as const,
      lighting: "Halo" as const,
      face: {
        enabled: true,
        color: { source: "CUSTOM" as const, srgb: "#334455" },
      },
      return: { enabled: false, color: { source: "ARTWORK" as const } },
      led: { enabled: false, color: { source: "ARTWORK" as const } },
      backer: { enabled: false as const },
    },
    nightView: false,
    artworkVersionId: artwork.id,
    errorCode: null,
  };
  let releaseDecode!: () => void;
  const decodeGate = new Promise<void>((resolve) => {
    releaseDecode = resolve;
  });
  let selectedJob: typeof job | null = null;
  let expanded = false;
  const onExpandedChange = (value: boolean) => {
    expanded = value;
  };
  const preview = loadMockupPreviewFromCache(
    cache,
    cacheKey,
    async () => job,
    () => decodeGate,
    (generation) => {
      selectedJob = generation as typeof job;
    },
  );

  await Promise.resolve();
  await Promise.resolve();
  expect(selectedJob).toEqual(job);
  expect(
    selectedJob && savedCompositionForPhoto(selectedJob, "14"),
  ).toMatchObject({
    generationId: "31",
    spec: { material: "Aluminum" },
  });

  const panelProps = () => ({
    projectId: "41",
    signId: "7",
    photoVersionId: "20",
    signName: "Fixture Sign",
    artworks: [artwork],
    busy: false,
    uploadError: null,
    onUpload: async () => null,
    savedComposition: savedCompositionForPhoto(selectedJob, "14") ?? undefined,
    expanded,
    onExpandedChange,
  });
  hooks.slots = [];
  hooks.index = 0;
  hooks.pending = [];
  let tree;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    hooks.index = 0;
    tree = MockupCompositionPanel(panelProps());
    runEffects();
  }
  const toggle = findElement(
    tree,
    (element) => typeof element.props["aria-expanded"] === "boolean",
  );
  expect(expanded).toBe(true);
  expect(toggle?.props["aria-expanded"]).toBe(true);
  expect(
    JSON.parse(
      storage.entries.get("signflow:mockup-composition:41:7:20") ?? "{}",
    ),
  ).toMatchObject({ material: "Aluminum", faceColor: "#334455" });

  releaseDecode();
  await expect(preview).resolves.toEqual(job);
});

it("persists the photo's Night View generation choice without changing canvas display", () => {
  const storage = createStorage();
  vi.stubGlobal("window", { localStorage: storage });
  const changed: boolean[] = [];
  const props = {
    projectId: "41",
    compositionScope: { signId: "7", photoVersionId: "19" },
    onNightViewChange: (enabled: boolean) => changed.push(enabled),
  };

  hooks.slots = [];
  hooks.index = 0;
  hooks.pending = [];
  MockupNightViewCard(props);
  runEffects();
  hooks.index = 0;
  const tree = MockupNightViewCard(props);
  const toggle = findElement(
    tree,
    (element) => element.props["aria-label"] === "Generate night view",
  );
  expect(toggle?.props["aria-checked"]).toBe(true);

  (toggle?.props.onClick as () => void)();

  expect(changed).toEqual([]);
  expect(
    JSON.parse(
      storage.entries.get("signflow:mockup-composition:41:7:19") ?? "null",
    ),
  ).toMatchObject({ nightView: false });
});

it("activates the native remove button, persists an empty photo assignment, and leaves source artwork intact", () => {
  const storage = createStorage();
  const fetchMock = vi.fn();
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("fetch", fetchMock);

  renderComponent(baseProps());
  runEffects();
  let tree = renderComponent(baseProps());
  const removeButton = findElement(
    tree,
    (element) => element.props["aria-label"] === "Remove artwork",
  );
  expect(removeButton).not.toBeNull();
  expect(removeButton?.props.type).toBe("button");
  expect(removeButton?.props.title).toBe(
    "Remove artwork from the current photo",
  );

  (removeButton?.props.onClick as () => void)();
  expect(storage.entries.get("signflow:mockup-artworks:41:7:19")).toBe("[]");

  tree = renderComponent(baseProps());
  expect(
    findElement(
      tree,
      (element) => element.props["aria-label"] === "Remove artwork",
    ),
  ).toBeNull();
  expect(storage.writes).toContainEqual([
    "signflow:mockup-artworks:41:7:19",
    "[]",
  ]);
  expect(baseProps().artworks).toEqual([artwork]);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("restores a saved empty state on a fresh component mount without affecting another photo", () => {
  const storage = createStorage();
  storage.entries.set("signflow:mockup-artworks:41:7:19", "[]");
  vi.stubGlobal("window", { localStorage: storage });

  hooks.slots = [];
  hooks.index = 0;
  hooks.pending = [];
  renderComponent(baseProps());
  runEffects();
  const afterReload = renderComponent(baseProps());
  expect(
    findElement(
      afterReload,
      (element) => element.props["aria-label"] === "Remove artwork",
    ),
  ).toBeNull();

  const otherPhotoArtwork = { ...artwork, id: "22", photoVersionId: "20" };
  renderComponent(baseProps("20", [otherPhotoArtwork]));
  runEffects();
  const otherPhoto = renderComponent(baseProps("20", [otherPhotoArtwork]));
  expect(
    findElement(
      otherPhoto,
      (element) => element.props["aria-label"] === "Remove artwork",
    ),
  ).not.toBeNull();
  expect(storage.entries.get("signflow:mockup-artworks:41:7:19")).toBe("[]");
});

it("restores the saved Mockup spec over a clean cache from an older generation", () => {
  const storage = createStorage();
  storage.entries.set(
    "signflow:mockup-composition:41:7:19:draft",
    JSON.stringify({ baseGenerationId: "30", dirty: false }),
  );
  storage.entries.set(
    "signflow:mockup-composition:41:7:19",
    JSON.stringify({ material: "Polycarbonate", faceColor: "#112233" }),
  );
  storage.entries.set("signflow:mockup-artworks:41:7:19", "[]");
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("document", {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  });

  const props = {
    projectId: "41",
    signId: "7",
    photoVersionId: "19",
    signName: "Fixture Sign",
    artworks: [artwork],
    busy: false,
    uploadError: null,
    onUpload: async () => null,
    savedComposition: {
      generationId: "31",
      spec: {
        signType: "Dimensional Letters" as const,
        fabrication: "Fabricate only the selected sign construction",
        material: "Aluminum" as const,
        mounting: "Backer Mount" as const,
        lighting: "Front-lit" as const,
        face: {
          enabled: true,
          color: { source: "CUSTOM" as const, srgb: "#334455" },
        },
        return: { enabled: false, color: { source: "ARTWORK" as const } },
        led: { enabled: false, color: { source: "ARTWORK" as const } },
        backer: { enabled: false as const },
      },
      nightView: false,
      artworkVersionId: artwork.id,
    },
  };

  hooks.slots = [];
  hooks.index = 0;
  hooks.pending = [];
  let tree = MockupCompositionPanel(props);
  runEffects();
  hooks.index = 0;
  tree = MockupCompositionPanel(props);
  runEffects();
  hooks.index = 0;
  tree = MockupCompositionPanel(props);

  const restoredPreferences = JSON.parse(
    storage.entries.get("signflow:mockup-composition:41:7:19") ?? "{}",
  ) as Record<string, unknown>;
  expect(restoredPreferences.material).toBe("Aluminum");
  expect(restoredPreferences.faceColor).toBe("#334455");
  expect(
    findElement(
      tree,
      (element) => element.props["aria-label"] === "Remove artwork",
    ),
  ).not.toBeNull();
});

it("restores the saved DAY/NIGHT choice over a clean cache from an older generation", () => {
  const storage = createStorage();
  storage.entries.set(
    "signflow:mockup-composition:41:7:19:draft",
    JSON.stringify({ baseGenerationId: "30", dirty: false }),
  );
  storage.entries.set(
    "signflow:mockup-composition:41:7:19",
    JSON.stringify({ nightView: false }),
  );
  vi.stubGlobal("window", { localStorage: storage });

  const props = {
    projectId: "41",
    compositionScope: { signId: "7", photoVersionId: "19" },
    savedComposition: {
      generationId: "31",
      spec: {
        signType: "Channel Letters" as const,
        fabrication: "Fabricate only the selected sign construction",
        material: "Acrylic" as const,
        mounting: "Flush Mount" as const,
        lighting: "Halo" as const,
        face: { enabled: false, color: { source: "ARTWORK" as const } },
        return: { enabled: false, color: { source: "ARTWORK" as const } },
        led: { enabled: false, color: { source: "ARTWORK" as const } },
        backer: { enabled: false as const },
      },
      nightView: true,
    },
  };

  hooks.slots = [];
  hooks.index = 0;
  hooks.pending = [];
  let tree = MockupNightViewCard(props);
  runEffects();
  hooks.index = 0;
  tree = MockupNightViewCard(props);
  runEffects();
  hooks.index = 0;
  tree = MockupNightViewCard(props);

  const nightSwitch = findElement(
    tree,
    (element) => element.props["aria-label"] === "Generate night view",
  );
  expect(nightSwitch?.props["aria-checked"]).toBe(true);
});

const savedDraftFixture = {
  generationId: "31",
  spec: {
    signType: "Channel Letters" as const,
    fabrication: "Fabricate only the selected sign construction",
    material: "Aluminum" as const,
    mounting: "Flush Mount" as const,
    lighting: "Halo" as const,
    face: {
      enabled: true,
      color: { source: "CUSTOM" as const, srgb: "#334455" },
    },
    return: { enabled: false, color: { source: "ARTWORK" as const } },
    led: {
      enabled: true,
      color: { source: "CUSTOM" as const, srgb: "#FFFFFF" },
    },
    backer: { enabled: false as const },
  },
  nightView: true,
  artworkVersionId: artwork.id,
};

function setupDraftPanel(storage: ReturnType<typeof createStorage>) {
  vi.stubGlobal("window", { localStorage: storage });
  vi.stubGlobal("document", {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
  });
  return {
    projectId: "41",
    signId: "7",
    photoVersionId: "19",
    signName: "Fixture Sign",
    artworks: [artwork],
    busy: false,
    uploadError: null,
    onUpload: async () => null,
  };
}

function settleDraftPanel(props: Parameters<typeof MockupCompositionPanel>[0]) {
  let tree;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    hooks.index = 0;
    hooks.pending = [];
    tree = MockupCompositionPanel(props);
    runEffects();
  }
  return findElement(
    tree,
    (element) => typeof element.props.updateColor === "function",
  );
}

it("preserves legacy custom colors whose provenance cannot distinguish user edits from a cache", () => {
  const storage = createStorage();
  const key = "signflow:mockup-composition:41:7:19";
  storage.entries.set(
    key,
    JSON.stringify({
      faceColor: "#52D72D",
      returnColor: "#BCB138",
      ledColor: "#C13E3E",
      faceSource: "CUSTOM",
      returnSource: "CUSTOM",
      ledSource: "CUSTOM",
    }),
  );
  const props = setupDraftPanel(storage);
  const controls = settleDraftPanel({
    ...props,
    savedComposition: savedDraftFixture,
  });
  expect(controls?.props.preferences).toMatchObject({
    faceColor: "#52D72D",
    returnColor: "#BCB138",
    ledColor: "#C13E3E",
  });
  expect(JSON.parse(storage.entries.get(`${key}:draft`) ?? "null")).toEqual({
    baseGenerationId: "31",
    dirty: true,
  });
});

it("protects an actual color edit from a late saved-generation RPC and a photo remount", () => {
  const storage = createStorage();
  const props = setupDraftPanel(storage);
  const initial = settleDraftPanel(props);
  (
    initial?.props.updateColor as (
      source: string,
      key: string,
      color: string,
    ) => void
  )("faceSource", "faceColor", "#52D72D");
  const late = settleDraftPanel({
    ...props,
    savedComposition: savedDraftFixture,
  });
  expect(late?.props.preferences).toMatchObject({
    faceColor: "#52D72D",
    faceSource: "CUSTOM",
    faceEnabled: true,
  });
  hooks.slots = [];
  const remounted = settleDraftPanel({
    ...props,
    savedComposition: savedDraftFixture,
  });
  expect(remounted?.props.preferences).toMatchObject({ faceColor: "#52D72D" });
});

it("restores a new saved generation over a draft based on an older saved generation", () => {
  const storage = createStorage();
  const props = setupDraftPanel(storage);
  const initial = settleDraftPanel({
    ...props,
    savedComposition: savedDraftFixture,
  });
  (
    initial?.props.updateColor as (
      source: string,
      key: string,
      color: string,
    ) => void
  )("faceSource", "faceColor", "#52D72D");
  const newer = settleDraftPanel({
    ...props,
    savedComposition: { ...savedDraftFixture, generationId: "32" },
  });
  expect(newer?.props.preferences).toMatchObject({
    material: "Aluminum",
    faceColor: "#334455",
  });
  expect(
    JSON.parse(
      storage.entries.get("signflow:mockup-composition:41:7:19:draft") ??
        "null",
    ),
  ).toEqual({ baseGenerationId: "32", dirty: false });
});

it("lets explicit generation restore replace a dirty draft of the same generation", () => {
  const storage = createStorage();
  const props = setupDraftPanel(storage);
  const initial = settleDraftPanel({
    ...props,
    savedComposition: savedDraftFixture,
  });
  (
    initial?.props.updateColor as (
      source: string,
      key: string,
      color: string,
    ) => void
  )("faceSource", "faceColor", "#52D72D");
  const forced = settleDraftPanel({
    ...props,
    savedComposition: savedDraftFixture,
    forceArtworkSelectionGenerationId: "31",
  });
  expect(forced?.props.preferences).toMatchObject({ faceColor: "#334455" });
});

it.each([false, true])(
  "restores Night View without replacing Artwork fabrication with the Primary text spec (pure text=%s)",
  (pureText) => {
    const storage = createStorage();
    const key = "signflow:mockup-composition:41:7:19";
    storage.entries.set(
      key,
      JSON.stringify({
        signType: "Channel Letters",
        material: "Acrylic",
        faceEnabled: true,
        faceSource: "CUSTOM",
        faceColor: "#F5F5F5",
        returnEnabled: true,
        returnSource: "CUSTOM",
        returnColor: "#2E6BE5",
        nightView: false,
      }),
    );
    storage.entries.set(
      key + ":draft",
      JSON.stringify({ baseGenerationId: "30", dirty: false }),
    );
    vi.stubGlobal("window", { localStorage: storage });
    const artworkSpec = {
      ...savedDraftFixture.spec,
      material: "Acrylic" as const,
      face: {
        enabled: true,
        color: { source: "CUSTOM" as const, srgb: "#F5F5F5" },
      },
      return: {
        enabled: true,
        color: { source: "CUSTOM" as const, srgb: "#2E6BE5" },
      },
    };
    const spec = {
      ...savedDraftFixture.spec,
      face: {
        enabled: true,
        color: { source: "CUSTOM" as const, srgb: "#342BB6" },
      },
      return: {
        enabled: true,
        color: { source: "CUSTOM" as const, srgb: "#000000" },
      },
      composition: {
        version: 1 as const,
        artworkHash: "b".repeat(64),
        widthPixels: 200,
        heightPixels: 300,
        textLines: [],
        artworkElements: pureText
          ? []
          : [
              {
                artworkVersionId: artwork.id,
                sourceHash: artwork.hash,
                bounds: { x: 0, y: 0, width: 1, height: 0.2 },
                placement: {
                  centerX: 0.5,
                  centerY: 0.2,
                  widthRatio: 0.6,
                  rotationDegrees: 0,
                },
                spec: artworkSpec,
              },
            ],
      },
    };
    const props = {
      projectId: "41",
      compositionScope: { signId: "7", photoVersionId: "19" },
      savedComposition: { ...savedDraftFixture, spec },
    };
    for (let attempt = 0; attempt < 4; attempt += 1) {
      hooks.index = 0;
      hooks.pending = [];
      MockupNightViewCard(props);
      runEffects();
    }
    expect(JSON.parse(storage.entries.get(key) ?? "{}")).toMatchObject({
      material: "Acrylic",
      faceColor: "#F5F5F5",
      returnColor: "#2E6BE5",
      nightView: true,
    });
    const panelProps = setupDraftPanel(storage);
    hooks.slots = [];
    const reloaded = settleDraftPanel(panelProps);
    expect(reloaded?.props.preferences).toMatchObject({
      material: "Acrylic",
      faceColor: "#F5F5F5",
      returnColor: "#2E6BE5",
      nightView: true,
    });
  },
);

it("preserves a Night View edit while a saved snapshot arrives after the user toggles it", () => {
  const storage = createStorage();
  vi.stubGlobal("window", { localStorage: storage });
  const props = {
    projectId: "41",
    compositionScope: { signId: "7", photoVersionId: "19" },
  };
  const settle = (savedComposition?: typeof savedDraftFixture) => {
    let tree;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      hooks.index = 0;
      hooks.pending = [];
      tree = MockupNightViewCard({ ...props, savedComposition });
      runEffects();
    }
    return findElement(
      tree,
      (element) => element.props["aria-label"] === "Generate night view",
    );
  };
  const initial = settle();
  (initial?.props.onClick as () => void)();
  expect(settle(savedDraftFixture)?.props["aria-checked"]).toBe(false);
  hooks.slots = [];
  expect(settle(savedDraftFixture)?.props["aria-checked"]).toBe(false);
});

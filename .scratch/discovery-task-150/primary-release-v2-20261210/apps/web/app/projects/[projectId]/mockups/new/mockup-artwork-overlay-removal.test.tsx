import * as React from "react";
import { afterEach, expect, it, vi } from "vitest";
import {
  findArtworkAlphaBounds,
  FULL_ARTWORK_ALPHA_BOUNDS,
} from "../../../../../src/lib/projects/artwork-alpha-bounds";

const hooks = vi.hoisted(() => ({
  slots: [] as Array<
    | { kind: "state"; value: unknown }
    | { kind: "ref"; value: { current: unknown } }
    | undefined
  >,
  index: 0,
  pending: [] as Array<() => void>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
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
    useEffect: (effect: () => void) => hooks.pending.push(effect),
    useLayoutEffect: () => {},
    useCallback: (callback: unknown) => callback,
    useMemo: (factory: () => unknown) => factory(),
    useId: () => `test-id-${hooks.index++}`,
  };
});

vi.mock("../../mockup-composition-preferences", () => ({
  useMockupCompositionPreferences: () => ({
    preferences: {
      signType: "Channel Letters",
      lighting: "Front Lit",
      mount: "Raceway Mount",
      material: "Aluminum",
      faceEnabled: true,
      faceSource: "CUSTOM",
      faceColor: "#000003",
      returnEnabled: true,
      returnSource: "CUSTOM",
      returnColor: "#000000",
      ledEnabled: true,
      ledSource: "CUSTOM",
      ledColor: "#FFFFFF",
      nightView: true,
    },
    update: () => {},
    updateColor: () => {},
  }),
}));

import { MockupCompositionPanel } from "./mockup-editor";
import { CleanupComparison } from "./cleanup-controls";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const artwork = {
  id: "artwork-12",
  assetUrl: "/logo.svg",
  widthPixels: 200,
  heightPixels: 80,
  photoVersionId: "19",
  hash: "a".repeat(64),
  contentType: "image/svg+xml",
  createdAt: "2026-11-01T00:00:00.000Z",
};

function resetHooks() {
  hooks.slots = [];
  hooks.index = 0;
  hooks.pending = [];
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

function findElements(
  node: unknown,
  predicate: (element: {
    type: unknown;
    props: Record<string, unknown>;
  }) => boolean,
): Array<{ type: unknown; props: Record<string, unknown> }> {
  if (Array.isArray(node))
    return node.flatMap((child) => findElements(child, predicate));
  if (!node || typeof node !== "object") return [];
  const element = node as { type?: unknown; props?: Record<string, unknown> };
  return [
    ...(element.props &&
    predicate(element as { type: unknown; props: Record<string, unknown> })
      ? [element as { type: unknown; props: Record<string, unknown> }]
      : []),
    ...findElements(element.props?.children, predicate),
  ];
}

function createStorage(initial: Record<string, string>) {
  const entries = new Map(Object.entries(initial));
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetHooks();
});

it("removes the overlay artwork only from the selected photo assignment", () => {
  const selectedPhotoKey = "signflow:mockup-artworks:41:7:19";
  const otherPhotoKey = "signflow:mockup-artworks:41:7:20";
  const storage = createStorage({
    [selectedPhotoKey]: '["artwork-12"]',
    [otherPhotoKey]: '["artwork-22"]',
  });
  vi.stubGlobal("window", { localStorage: storage });
  const sourceArtwork = [artwork];
  let removeAction: ((artworkId: string) => void) | null = null;

  resetHooks();
  MockupCompositionPanel({
    projectId: "41",
    signId: "7",
    photoVersionId: "19",
    signName: "Sign 5",
    artworks: sourceArtwork,
    busy: false,
    uploadError: null,
    onUpload: async () => null,
    onRemoveArtworkActionChange: (action) => {
      removeAction = action;
    },
  });
  for (const effect of hooks.pending) effect();

  expect(removeAction).toBeTypeOf("function");
  resetHooks();
  const comparison = CleanupComparison({
    beforeUrl: "/before.png",
    afterUrl: "/after.png",
    afterArtworks: sourceArtwork,
    position: 0,
    onPositionChange: () => {},
    onRemoveArtwork: (artworkId) => removeAction?.(artworkId),
  });
  const overlay = findElement(
    comparison,
    (element) =>
      typeof element.type === "function" &&
      element.type.name === "EditableAfterArtwork",
  );
  expect(overlay).not.toBeNull();

  resetHooks();
  const renderedOverlay = (
    overlay?.type as (props: Record<string, unknown>) => unknown
  )({
    ...overlay?.props,
    selected: true,
    visibleAlphaBounds: FULL_ARTWORK_ALPHA_BOUNDS,
  });
  const removeButton = findElement(
    renderedOverlay,
    (element) => element.props["data-artwork-remove"] === "artwork-12",
  );
  expect(removeButton).not.toBeNull();
  (
    removeButton?.props.onClick as (event: {
      stopPropagation: () => void;
    }) => void
  )({
    stopPropagation: () => {},
  });

  expect(storage.entries.get(selectedPhotoKey)).toBe("[]");
  expect(storage.entries.get(otherPhotoKey)).toBe('["artwork-22"]');
  expect(sourceArtwork).toEqual([artwork]);
});

it("replaces only the current photo artwork and appends only when Add another artwork is used", async () => {
  const currentKey = "signflow:mockup-artworks:41:7:19";
  const otherKey = "signflow:mockup-artworks:41:7:20";
  const storage = createStorage({
    [currentKey]: '["artwork-12"]',
    [otherKey]: '["artwork-b"]',
  });
  vi.stubGlobal("window", { localStorage: storage });
  const calls: Array<["replace" | "append" | "replace-assignment", string]> =
    [];
  const onUpload = async (
    _file: File,
    mode: "replace" | "append" | "replace-assignment",
    photoVersionId: string,
  ) => {
    calls.push([mode, photoVersionId]);
    return mode === "replace" ? "artwork-new" : "artwork-extra";
  };
  const renderPanel = (artworks: (typeof artwork)[]) => {
    hooks.index = 0;
    hooks.pending = [];
    return MockupCompositionPanel({
      projectId: "41",
      signId: "7",
      photoVersionId: "19",
      signName: "Sign 5",
      artworks,
      busy: false,
      uploadError: null,
      onUpload,
    });
  };
  const fileInput = (node: unknown, index: number) => {
    const inputs = findElements(
      node,
      (element) => element.type === "input" && element.props.type === "file",
    );
    return inputs[index]?.props.onChange as (event: {
      currentTarget: { files: File[]; value: string };
    }) => void;
  };
  const file = { name: "logo.svg" } as File;
  renderPanel([artwork]);
  for (const effect of hooks.pending) effect();

  fileInput(
    renderPanel([artwork]),
    0,
  )({ currentTarget: { files: [file], value: "logo.svg" } });
  await Promise.resolve();
  await Promise.resolve();
  expect(calls).toEqual([["replace", "19"]]);
  expect(storage.entries.get(currentKey)).toBe('["artwork-new"]');
  expect(storage.entries.get(otherKey)).toBe('["artwork-b"]');

  const newArtwork = { ...artwork, id: "artwork-new" };
  renderPanel([artwork, newArtwork]);
  for (const effect of hooks.pending) effect();
  fileInput(
    renderPanel([artwork, newArtwork]),
    1,
  )({ currentTarget: { files: [file], value: "logo.svg" } });
  await Promise.resolve();
  await Promise.resolve();
  expect(calls).toEqual([
    ["replace", "19"],
    ["append", "19"],
  ]);
  expect(storage.entries.get(currentKey)).toBe(
    '["artwork-new","artwork-extra"]',
  );
  expect(storage.entries.get(otherKey)).toBe('["artwork-b"]');
});

it("selects the 2D sign on double-click and keeps its dimension editor inline", () => {
  const selectedIds: string[] = [];
  resetHooks();
  const comparison = CleanupComparison({
    beforeUrl: "/before.png",
    afterUrl: "/after.png",
    afterArtworks: [artwork],
    dimensionArtwork: artwork,
    photoWidthPixels: 4000,
    photoHeightPixels: 2000,
    corePixelsPerInch: 8,
    dimensionsStorageKey: "signflow:mockup-dimensions:41:7:19",
    position: 0,
    onPositionChange: () => {},
  });
  const overlay = findElement(
    comparison,
    (element) =>
      typeof element.type === "function" &&
      element.type.name === "EditableAfterArtwork",
  );
  expect(overlay).not.toBeNull();

  resetHooks();
  const renderOverlay = overlay?.type as (
    props: Record<string, unknown>,
  ) => unknown;
  const unselected = renderOverlay({
    ...overlay?.props,
    visibleAlphaBounds: FULL_ARTWORK_ALPHA_BOUNDS,
    onSelect: (id: string | null) => {
      if (id) selectedIds.push(id);
    },
  });
  const signBox = findElement(
    unselected,
    (element) => element.props["data-placement-kind"] === "artwork",
  );
  (
    signBox?.props.onDoubleClick as (event: {
      stopPropagation: () => void;
    }) => void
  )({
    stopPropagation: () => {},
  });
  expect(selectedIds).toEqual([artwork.id]);

  resetHooks();
  const selected = renderOverlay({
    ...overlay?.props,
    selected: true,
    visibleAlphaBounds: FULL_ARTWORK_ALPHA_BOUNDS,
    dimension: {
      dimensions: {
        widthInches: 40,
        heightInches: 16,
        areaSquareInches: 640,
      },
      unit: "IN",
      pixelsPerInch: 8,
      onSave: () => true,
    },
    onSelect: (id: string | null) => {
      if (id) selectedIds.push(id);
    },
  });
  const marker = findElement(
    selected,
    (element) =>
      typeof element.type === "function" &&
      element.type.name === "EditableDimensionMarker",
  );
  expect(marker).not.toBeNull();

  resetHooks();
  const renderMarker = marker?.type as (
    props: Record<string, unknown>,
  ) => unknown;
  const readOnlyBadge = renderMarker(marker?.props ?? {});
  const badgeButton = findElement(
    readOnlyBadge,
    (element) =>
      element.props["aria-label"] ===
      "Estimated sign dimensions. Double-click to edit inline.",
  );
  (
    badgeButton?.props.onDoubleClick as (event: {
      stopPropagation: () => void;
    }) => void
  )({
    stopPropagation: () => {},
  });
  hooks.index = 0;
  const inlineEditor = renderMarker(marker?.props ?? {});
  expect(
    findElement(inlineEditor, (element) => element.type === "form"),
  ).not.toBeNull();
  expect(
    findElement(
      inlineEditor,
      (element) => element.props["aria-label"] === "Sign width (IN)",
    ),
  ).not.toBeNull();
  expect(
    findElement(
      inlineEditor,
      (element) => element.props["aria-label"] === "Sign height (IN)",
    ),
  ).not.toBeNull();
  expect(
    findElement(
      inlineEditor,
      (element) => element.props.className === "dimensionEditor",
    ),
  ).toBeNull();
});

it("finds the visible alpha bounds instead of including transparent artwork padding", () => {
  const pixels = new Uint8ClampedArray(6 * 4 * 4);
  for (let y = 1; y <= 2; y += 1) {
    for (let x = 2; x <= 4; x += 1) pixels[(y * 6 + x) * 4 + 3] = 255;
  }

  expect(findArtworkAlphaBounds({ width: 6, height: 4, data: pixels })).toEqual(
    {
      left: 2 / 6,
      top: 1 / 4,
      width: 3 / 6,
      height: 2 / 4,
    },
  );
});

it("opens the dimension editor on the same double-click that selects the 2D artwork", () => {
  resetHooks();
  const comparison = CleanupComparison({
    beforeUrl: "/before.png",
    afterUrl: "/after.png",
    afterArtworks: [artwork],
    dimensionArtwork: artwork,
    photoWidthPixels: 4000,
    photoHeightPixels: 2000,
    corePixelsPerInch: 8,
    dimensionsStorageKey: "signflow:mockup-dimensions:41:7:19",
    position: 0,
    onPositionChange: () => {},
  });
  const overlay = findElement(
    comparison,
    (element) =>
      typeof element.type === "function" &&
      element.type.name === "EditableAfterArtwork",
  );
  expect(overlay).not.toBeNull();

  const renderOverlay = overlay?.type as (
    props: Record<string, unknown>,
  ) => unknown;
  resetHooks();
  const unselected = renderOverlay({
    ...overlay?.props,
    visibleAlphaBounds: FULL_ARTWORK_ALPHA_BOUNDS,
  });
  const artworkBox = findElement(
    unselected,
    (element) => element.props["data-artwork-id"] === artwork.id,
  );
  (
    artworkBox?.props.onDoubleClick as (event: {
      stopPropagation: () => void;
    }) => void
  )({ stopPropagation: () => {} });

  hooks.index = 0;
  hooks.pending = [];
  const selected = renderOverlay({
    ...overlay?.props,
    selected: true,
    visibleAlphaBounds: FULL_ARTWORK_ALPHA_BOUNDS,
    dimension: {
      dimensions: {
        widthInches: 40,
        heightInches: 16,
        areaSquareInches: 640,
      },
      unit: "IN",
      pixelsPerInch: 8,
      onOverallCollision: () => {},
      onSave: () => true,
    },
  });
  const marker = findElement(
    selected,
    (element) =>
      typeof element.type === "function" &&
      element.type.name === "EditableDimensionMarker",
  );
  expect(marker?.props.editOnMount).toBe(true);

  resetHooks();
  const inlineEditor = (
    marker?.type as (props: Record<string, unknown>) => unknown
  )(marker?.props ?? {});
  expect(
    findElement(inlineEditor, (element) => element.type === "form"),
  ).not.toBeNull();
});

it("recovers measured artwork controls after alpha loading initially fails", async () => {
  const content = new Uint8ClampedArray(4 * 4 * 4);
  for (let y = 1; y <= 2; y += 1) {
    for (let x = 1; x <= 2; x += 1) content[(y * 4 + x) * 4 + 3] = 255;
  }
  const canvasContext = {
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: content })),
  };
  const decodeImage = vi.fn(async () => {});
  class AlphaImage {
    src = "";
    decode = decodeImage;
  }
  const fetchArtwork = vi
    .fn()
    .mockResolvedValueOnce({ ok: false, status: 403 })
    .mockResolvedValueOnce({
      ok: true,
      blob: async () => new Blob(["artwork"]),
    });
  vi.stubGlobal("fetch", fetchArtwork);
  vi.stubGlobal("window", { Image: AlphaImage });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:artwork-alpha");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.stubGlobal("document", {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => canvasContext,
    }),
  });
  const sourceArtwork = {
    ...artwork,
    assetUrl: `/api/projects/41/assets/${artwork.hash}`,
  };
  resetHooks();
  const comparison = CleanupComparison({
    beforeUrl: "/before.png",
    afterUrl: "/after.png",
    afterArtworks: [sourceArtwork],
    position: 0,
    onPositionChange: () => {},
  });
  const overlay = findElement(
    comparison,
    (element) =>
      typeof element.type === "function" &&
      element.type.name === "EditableAfterArtwork",
  );
  expect(overlay).not.toBeNull();
  const renderOverlay = overlay?.type as (
    props: Record<string, unknown>,
  ) => unknown;
  const measuredBounds: Array<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null> = [];
  resetHooks();
  const rendered = renderOverlay({
    ...overlay?.props,
    onAlphaBoundsChange: (
      _id: string,
      bounds: NonNullable<(typeof measuredBounds)[number]> | null,
    ) => measuredBounds.push(bounds),
  });
  const logoImage = findElement(
    rendered,
    (element) => element.props.alt === "2D artwork preview",
  );
  expect(logoImage?.props.src).toBe(
    `/api/projects/41/assets/${artwork.hash}?variant=display`,
  );
  const onLoad = logoImage?.props.onLoad as (event: {
    currentTarget: {
      complete: boolean;
      naturalWidth: number;
      naturalHeight: number;
    };
  }) => void;
  onLoad({
    currentTarget: {
      complete: true,
      naturalWidth: 4,
      naturalHeight: 4,
    },
  });

  await vi.waitFor(() => {
    expect(fetchArtwork).toHaveBeenCalledWith(
      `/api/projects/41/assets/${artwork.hash}?download=1`,
      { credentials: "same-origin" },
    );
    expect(measuredBounds).toEqual([null]);
  });
  resetHooks();
  const unavailable = renderOverlay({
    ...overlay?.props,
    visibleAlphaBounds: measuredBounds[0],
  });
  expect(
    findElement(
      unavailable,
      (element) => element.props["data-visible-artwork-bounds"] === true,
    ),
  ).toBeNull();
  expect(
    findElement(
      unavailable,
      (element) => element.props["data-artwork-remove"] === "artwork-12",
    ),
  ).toBeNull();

  onLoad({
    currentTarget: {
      complete: true,
      naturalWidth: 4,
      naturalHeight: 4,
    },
  });
  await vi.waitFor(() => {
    expect(fetchArtwork).toHaveBeenCalledTimes(2);
    expect(decodeImage).toHaveBeenCalledOnce();
    expect(measuredBounds).toEqual([
      null,
      { left: 0.25, top: 0.25, width: 0.5, height: 0.5 },
    ]);
  });
  resetHooks();
  const bounded = renderOverlay({
    ...overlay?.props,
    visibleAlphaBounds: measuredBounds[1],
  });
  const selection = findElement(
    bounded,
    (element) => element.props["data-visible-artwork-bounds"] === true,
  );
  expect(selection?.props.style).toEqual({
    left: "25%",
    top: "25%",
    width: "50%",
    height: "50%",
  });
});

it("reads natural dimensions when the artwork image completed before its effect", () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403 }));
  const onImageSizeChange = vi.fn();
  resetHooks();
  const comparison = CleanupComparison({
    beforeUrl: "/before.png",
    afterUrl: "/after.png",
    afterArtworks: [artwork],
    position: 0,
    onPositionChange: () => {},
  });
  const overlay = findElement(
    comparison,
    (element) =>
      typeof element.type === "function" &&
      element.type.name === "EditableAfterArtwork",
  );
  expect(overlay).not.toBeNull();

  const renderOverlay = overlay?.type as (
    props: Record<string, unknown>,
  ) => unknown;
  resetHooks();
  const rendered = renderOverlay({
    ...overlay?.props,
    onImageSizeChange,
  });
  const image = findElement(
    rendered,
    (element) => element.props.alt === "2D artwork preview",
  );
  const imageRef = image?.props.ref as { current: unknown } | undefined;
  expect(imageRef).toBeDefined();
  if (!imageRef) return;
  imageRef.current = {
    complete: true,
    naturalWidth: 195,
    naturalHeight: 41,
    currentSrc: "/logo.svg",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };

  for (const effect of hooks.pending) effect();

  expect(onImageSizeChange).toHaveBeenCalledWith("artwork-12", {
    width: 195,
    height: 41,
  });
});

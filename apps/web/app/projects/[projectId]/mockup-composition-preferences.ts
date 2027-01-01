import type { MockupFilm,MockupSupport } from "@signflow/vertical-signage/mockup-text-composition";
import { useCallback, useEffect, useRef, useState } from "react";

export type MockupCompositionPreferences = Readonly<{
  signType: string;
  film?: MockupFilm;
  support?: MockupSupport;
  lighting: string;
  mount: string;
  material: string;
  faceEnabled: boolean;
  faceSource: "ARTWORK" | "CUSTOM";
  faceColor: string;
  returnEnabled: boolean;
  returnSource: "ARTWORK" | "CUSTOM";
  returnColor: string;
  ledEnabled: boolean;
  ledSource: "ARTWORK" | "CUSTOM";
  ledColor: string;
  nightView: boolean;
}>;

export const DEFAULT_MOCKUP_COMPOSITION_PREFERENCES: MockupCompositionPreferences =
  {
    signType: "Channel Letters",
    lighting: "Halo",
    mount: "Flush Mount",
    material: "Acrylic",
    faceEnabled: false,
    faceSource: "ARTWORK",
    faceColor: "#F4F0E6",
    returnEnabled: false,
    returnSource: "ARTWORK",
    returnColor: "#000000",
    ledEnabled: true,
    ledSource: "ARTWORK",
    ledColor: "#FFFFFF",
    nightView: true,
  };

export type MockupCompositionScope = Readonly<{
  signId: string;
  photoVersionId: string;
}>;

// Keep edits made while browser storage is unavailable across the separate
// Composition and Night View hooks that share a photo-scoped key.
const unsavedPreferences =
  typeof window === "undefined"
    ? null
    : new Map<string, MockupCompositionPreferences>();

type CompositionDraftProvenance = Readonly<{
  baseGenerationId: string | null;
  dirty: boolean;
}>;

// Provenance is separate so existing generation reads still receive plain values.
const pendingDraftProvenance = new Map<string, CompositionDraftProvenance>();

function readDraftProvenance(
  storageKey: string,
  storage: Pick<Storage, "getItem"> | null,
): CompositionDraftProvenance | null {
  const pending = pendingDraftProvenance.get(storageKey);
  if (pending) return pending;
  try {
    const value: unknown = JSON.parse(
      storage?.getItem(`${storageKey}:draft`) ?? "null",
    );
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const draft = value as Record<string, unknown>;
      if (
        typeof draft.dirty === "boolean" &&
        (draft.baseGenerationId === null ||
          typeof draft.baseGenerationId === "string")
      ) {
        return draft as CompositionDraftProvenance;
      }
    }
  } catch {
    // An old cache has no reliable provenance; preserve its possible user edits.
  }
  return null;
}

function writeDraftProvenance(
  storageKey: string,
  provenance: CompositionDraftProvenance,
  storage: Pick<Storage, "setItem"> | null,
) {
  try {
    if (!storage) throw new Error("Storage unavailable");
    storage.setItem(`${storageKey}:draft`, JSON.stringify(provenance));
    pendingDraftProvenance.delete(storageKey);
  } catch {
    pendingDraftProvenance.set(storageKey, provenance);
  }
}

function markDraftEdited(
  storageKey: string,
  storage: Pick<Storage, "getItem" | "setItem"> | null,
) {
  writeDraftProvenance(
    storageKey,
    {
      baseGenerationId:
        readDraftProvenance(storageKey, storage)?.baseGenerationId ?? null,
      dirty: true,
    },
    storage,
  );
}

function enabledForCustomColorSource(
  key: keyof MockupCompositionPreferences,
  value: unknown,
): Partial<MockupCompositionPreferences> {
  if (value !== "CUSTOM") return {};
  if (key === "faceSource") return { faceEnabled: true };
  if (key === "returnSource") return { returnEnabled: true };
  if (key === "ledSource") return { ledEnabled: true };
  return {};
}

export function mockupCompositionStorageKey(
  projectId: string,
  scope?: MockupCompositionScope,
): string {
  return scope
    ? `signflow:mockup-composition:${projectId}:${scope.signId}:${scope.photoVersionId}`
    : `signflow:mockup-composition:${projectId}`;
}

export function restoreMockupCompositionPreferences(
  photoStored: string | null,
  legacyStored: string | null,
  defaults: MockupCompositionPreferences,
): Readonly<{
  preferences: MockupCompositionPreferences;
  hasPhotoPreferences: boolean;
}> {
  const parse = (value: string | null) => {
    if (!value) return null;
    try {
      const parsed: unknown = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Partial<MockupCompositionPreferences>)
        : null;
    } catch {
      return null;
    }
  };
  const photoPreferences = parse(photoStored);
  if (photoPreferences) {
    return {
      preferences: { ...defaults, ...photoPreferences },
      hasPhotoPreferences: true,
    };
  }
  const legacyPreferences = parse(legacyStored);
  return {
    preferences: { ...defaults, ...legacyPreferences },
    hasPhotoPreferences: false,
  };
}

export function persistMockupCompositionUpdate<
  K extends keyof MockupCompositionPreferences,
>(
  current: MockupCompositionPreferences,
  storageKey: string,
  key: K,
  value: MockupCompositionPreferences[K],
  storage: Pick<Storage, "getItem" | "setItem"> | null,
): MockupCompositionPreferences {
  let latestSaved: Partial<MockupCompositionPreferences> = {};
  try {
    const saved = storage?.getItem(storageKey);
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      latestSaved = parsed as Partial<MockupCompositionPreferences>;
    }
  } catch {
    // Continue with the current in-memory preferences.
  }
  const next = {
    ...current,
    ...latestSaved,
    ...unsavedPreferences?.get(storageKey),
    [key]: value,
    ...enabledForCustomColorSource(key, value),
  };
  if (storage) {
    try {
      storage.setItem(storageKey, JSON.stringify(next));
      unsavedPreferences?.delete(storageKey);
    } catch {
      unsavedPreferences?.set(storageKey, next);
    }
  } else {
    unsavedPreferences?.set(storageKey, next);
  }
  markDraftEdited(storageKey, storage);
  return next;
}

export function persistMockupColorUpdate(
  current: MockupCompositionPreferences,
  storageKey: string,
  sourceKey: "faceSource" | "returnSource" | "ledSource",
  colorKey: "faceColor" | "returnColor" | "ledColor",
  color: string,
  storage: Pick<Storage, "getItem" | "setItem"> | null,
): MockupCompositionPreferences {
  let latestSaved: Partial<MockupCompositionPreferences> = {};
  try {
    const saved = storage?.getItem(storageKey);
    const parsed: unknown = saved ? JSON.parse(saved) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      latestSaved = parsed as Partial<MockupCompositionPreferences>;
    }
  } catch {
    // Continue with the current in-memory preferences.
  }
  const next = {
    ...current,
    ...latestSaved,
    ...unsavedPreferences?.get(storageKey),
    [sourceKey]: "CUSTOM" as const,
    [colorKey]: color,
    ...enabledForCustomColorSource(sourceKey, "CUSTOM"),
  };
  if (storage) {
    try {
      storage.setItem(storageKey, JSON.stringify(next));
      unsavedPreferences?.delete(storageKey);
    } catch {
      unsavedPreferences?.set(storageKey, next);
    }
  } else {
    unsavedPreferences?.set(storageKey, next);
  }
  markDraftEdited(storageKey, storage);
  return next;
}

export function useMockupCompositionPreferences(
  projectId: string,
  initial: Partial<MockupCompositionPreferences> = {},
  scope?: MockupCompositionScope,
) {
  const storageKey = mockupCompositionStorageKey(projectId, scope);
  const isPhotoScoped = scope !== undefined;
  const defaults = {
    ...DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
    ...initial,
  };
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;
  const [preferences, setPreferences] =
    useState<MockupCompositionPreferences>(defaults);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [hasStoredPreferences, setHasStoredPreferences] = useState(false);
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  useEffect(() => {
    setPreferencesLoaded(false);
    try {
      const saved = window.localStorage.getItem(storageKey);
      const legacySaved = isPhotoScoped
        ? window.localStorage.getItem(mockupCompositionStorageKey(projectId))
        : null;
      const restored = restoreMockupCompositionPreferences(
        saved,
        legacySaved,
        defaultsRef.current,
      );
      const pending = unsavedPreferences?.get(storageKey);
      const next = { ...restored.preferences, ...pending };
      preferencesRef.current = next;
      setPreferences(next);
      setHasStoredPreferences(restored.hasPhotoPreferences || !!pending);
    } catch {
      const pending = unsavedPreferences?.get(storageKey);
      const next = { ...defaultsRef.current, ...pending };
      setHasStoredPreferences(!!pending);
      preferencesRef.current = next;
      setPreferences(next);
    } finally {
      setPreferencesLoaded(true);
    }
  }, [isPhotoScoped, projectId, storageKey]);

  const restore = useCallback(
    (
      values: Partial<MockupCompositionPreferences>,
      saved?: Readonly<{ generationId: string; force?: boolean }>,
    ) => {
      let storage: Storage | null = null;
      try {
        storage = window.localStorage;
      } catch {
        // The in-memory draft still protects edits when storage is unavailable.
      }
      let stored: string | null = null;
      try {
        stored = storage?.getItem(storageKey) ?? null;
      } catch {
        // Fall back to this mounted photo's preferences.
      }
      const restored = restoreMockupCompositionPreferences(
        stored,
        null,
        preferencesRef.current,
      );
      if (saved && !saved.force) {
        const provenance = readDraftProvenance(storageKey, storage);
        // Legacy values may be real user choices. Bind them once instead of
        // silently discarding them during rollout of provenance tracking.
        const dirty = provenance?.dirty ?? restored.hasPhotoPreferences;
        if (
          dirty &&
          (!provenance?.baseGenerationId ||
            provenance.baseGenerationId === saved.generationId)
        ) {
          const next = {
            ...restored.preferences,
            ...unsavedPreferences?.get(storageKey),
          };
          preferencesRef.current = next;
          setPreferences(next);
          writeDraftProvenance(
            storageKey,
            { baseGenerationId: saved.generationId, dirty: true },
            storage,
          );
          return;
        }
      }
      const next = {
        ...defaultsRef.current,
        ...restored.preferences,
        ...unsavedPreferences?.get(storageKey),
        ...values,
      };
      preferencesRef.current = next;
      setPreferences(next);
      setHasStoredPreferences(true);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
        unsavedPreferences?.delete(storageKey);
      } catch {
        unsavedPreferences?.set(storageKey, next);
      }
      if (saved) {
        writeDraftProvenance(
          storageKey,
          { baseGenerationId: saved.generationId, dirty: false },
          storage,
        );
      }
    },
    [storageKey],
  );

  function update<K extends keyof MockupCompositionPreferences>(
    key: K,
    value: MockupCompositionPreferences[K],
  ) {
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
    } catch {
      // Keep composition settings in memory when browser storage is unavailable.
    }
    const next = persistMockupCompositionUpdate(
      preferencesRef.current,
      storageKey,
      key,
      value,
      storage,
    );
    preferencesRef.current = next;
    setPreferences(next);
    setHasStoredPreferences(true);
  }

  function updateColor(
    sourceKey: "faceSource" | "returnSource" | "ledSource",
    colorKey: "faceColor" | "returnColor" | "ledColor",
    color: string,
  ) {
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
    } catch {
      // Keep the selection in memory when browser storage is unavailable.
    }
    const next = persistMockupColorUpdate(
      preferencesRef.current,
      storageKey,
      sourceKey,
      colorKey,
      color,
      storage,
    );
    preferencesRef.current = next;
    setPreferences(next);
    setHasStoredPreferences(true);
  }

  return {
    preferences,
    update,
    updateColor,
    restore,
    preferencesLoaded,
    hasStoredPreferences,
  };
}

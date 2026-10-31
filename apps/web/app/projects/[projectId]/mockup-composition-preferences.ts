import { useEffect, useRef, useState } from "react";

export type MockupCompositionPreferences = Readonly<{
  signType: string;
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
    ledEnabled: false,
    ledSource: "ARTWORK",
    ledColor: "#FFFFFF",
    nightView: true,
  };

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
  const next = { ...current, ...latestSaved, [key]: value };
  try {
    storage?.setItem(storageKey, JSON.stringify(next));
  } catch {
    // Keep the latest selection in memory when browser storage is unavailable.
  }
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
    [sourceKey]: "CUSTOM" as const,
    [colorKey]: color,
  };
  try {
    storage?.setItem(storageKey, JSON.stringify(next));
  } catch {
    // Keep the latest selection in memory when browser storage is unavailable.
  }
  return next;
}

export function useMockupCompositionPreferences(
  projectId: string,
  initial: Partial<MockupCompositionPreferences> = {},
) {
  const storageKey = `signflow:mockup-composition:${projectId}`;
  const defaults = {
    ...DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
    ...initial,
  };
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;
  const [preferences, setPreferences] =
    useState<MockupCompositionPreferences>(defaults);
  const preferencesRef = useRef(preferences);
  preferencesRef.current = preferences;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          setPreferences({
            ...defaultsRef.current,
            ...(parsed as Partial<MockupCompositionPreferences>),
          });
        } else {
          setPreferences(defaultsRef.current);
        }
      } else {
        setPreferences(defaultsRef.current);
      }
    } catch {
      setPreferences(defaultsRef.current);
    }
  }, [storageKey]);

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
  }

  return { preferences, update, updateColor };
}

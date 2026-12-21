import {
  DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
  restoreMockupCompositionPreferences,
  type MockupCompositionPreferences,
} from "../../mockup-composition-preferences";

export type ProposalPreferenceColors = Readonly<{
  face: string | null;
  return: string | null;
  led: string | null;
}>;

const HEX = /^#[0-9a-f]{6}$/i;

function parsePreferenceMap(value: string | null): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};
    return parsed as Record<string, unknown>;
  } catch {
    return {};
  }
}

function customColor(
  preferences: MockupCompositionPreferences,
  sourceKey: "faceSource" | "returnSource" | "ledSource",
  colorKey: "faceColor" | "returnColor" | "ledColor",
): string | null {
  return preferences[sourceKey] === "CUSTOM" && HEX.test(preferences[colorKey])
    ? preferences[colorKey].toUpperCase()
    : null;
}

/**
 * Read the colours the user saved in the mockup editor. Those live in
 * localStorage (per project / sign / photo, keyed by artwork id), not in the
 * generation spec, so the proposal must merge them in explicitly.
 */
export function readProposalPreferenceColors(
  input: Readonly<{
    projectId: string;
    signId: string;
    photoId: string;
    artworkId?: string | null;
    storage?: Pick<Storage, "getItem"> | null;
  }>,
): ProposalPreferenceColors {
  const empty: ProposalPreferenceColors = {
    face: null,
    return: null,
    led: null,
  };
  const storage =
    input.storage === undefined
      ? typeof window === "undefined"
        ? null
        : window.localStorage
      : input.storage;
  if (!storage) return empty;

  const baseKey = `signflow:mockup-artwork-preferences:${input.projectId}:${input.signId}:${input.photoId}`;
  const photoStored = storage.getItem(baseKey);
  const legacyStored = storage.getItem(`${baseKey}:draft`);
  const map = {
    ...parsePreferenceMap(photoStored),
    ...parsePreferenceMap(legacyStored),
  };
  const artworkIds = [
    ...(input.artworkId ? [input.artworkId] : []),
    ...Object.keys(map),
  ];
  for (const id of artworkIds) {
    const raw = map[id];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const { preferences } = restoreMockupCompositionPreferences(
      JSON.stringify(raw),
      null,
      DEFAULT_MOCKUP_COMPOSITION_PREFERENCES,
    );
    const face = customColor(preferences, "faceSource", "faceColor");
    const returning = customColor(preferences, "returnSource", "returnColor");
    const led = customColor(preferences, "ledSource", "ledColor");
    if (face || returning || led) return { face, return: returning, led };
  }
  return empty;
}

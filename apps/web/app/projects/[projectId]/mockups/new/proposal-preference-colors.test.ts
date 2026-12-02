import { describe, expect, it } from "vitest";

import { readProposalPreferenceColors } from "./proposal-preference-colors";

const BASE = {
  projectId: "42",
  signId: "8",
  photoId: "72",
};

function storage(map: Record<string, string>): Pick<Storage, "getItem"> {
  return {
    getItem: (key: string) => map[key] ?? null,
  } as Pick<Storage, "getItem">;
}

describe("readProposalPreferenceColors", () => {
  const baseKey = "signflow:mockup-artwork-preferences:42:8:72";

  it("reads saved custom colours for the selected artwork", () => {
    const colors = readProposalPreferenceColors({
      ...BASE,
      artworkId: "101",
      storage: storage({
        [baseKey]: JSON.stringify({
          "101": {
            faceSource: "CUSTOM",
            faceColor: "#c33caa",
            returnSource: "CUSTOM",
            returnColor: "#6a4fc9",
            ledSource: "ARTWORK",
            ledColor: "#ffffff",
          },
        }),
      }),
    });
    expect(colors).toEqual({
      face: "#C33CAA",
      return: "#6A4FC9",
      led: null,
    });
  });

  it("prefers the draft copy when present", () => {
    const colors = readProposalPreferenceColors({
      ...BASE,
      storage: storage({
        [baseKey]: JSON.stringify({
          "101": { faceSource: "ARTWORK", faceColor: "#111111" },
        }),
        [`${baseKey}:draft`]: JSON.stringify({
          "101": {
            faceSource: "CUSTOM",
            faceColor: "#abcdef",
          },
        }),
      }),
    });
    expect(colors.face).toBe("#ABCDEF");
  });

  it("returns empty colours when nothing custom is saved", () => {
    const colors = readProposalPreferenceColors({
      ...BASE,
      storage: storage({}),
    });
    expect(colors).toEqual({ face: null, return: null, led: null });
  });
});

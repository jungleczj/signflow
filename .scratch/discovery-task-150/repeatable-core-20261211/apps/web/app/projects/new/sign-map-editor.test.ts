import { describe, expect, it } from "vitest";

import { ensureStartingSign } from "./sign-map-editor";

describe("ensureStartingSign", () => {
  it("starts a selected Project address with one centered S1 placement", () => {
    expect(ensureStartingSign([], "satellite", () => "draft-1")).toEqual([
      {
        id: "draft-1",
        name: "Sign 1",
        color: "#DC2626",
        shape: "WALL",
        border: true,
        pinLabel: "S1",
        placements: { satellite: { x: 0.5, y: 0.5 } },
      },
    ]);
  });

  it("does not replace Signs the user already configured", () => {
    const existing = [
      {
        id: "existing-sign",
        name: "North wall",
        color: "#2563EB",
        shape: "WALL" as const,
        border: true,
        pinLabel: "S4",
        placements: { satellite: { x: 0.2, y: 0.7 } },
      },
    ];

    expect(ensureStartingSign(existing, "satellite", () => "unused")).toBe(
      existing,
    );
  });
});

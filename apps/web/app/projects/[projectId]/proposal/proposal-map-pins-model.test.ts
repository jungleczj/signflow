import { describe, expect, it } from "vitest";

import { proposalMapPinsForSigns } from "./proposal-map-pins-model";

const signs = [
  {
    id: "41",
    name: "Sign 1",
    color: "#DC2626",
    pin_label: "S1",
    pin_shape: "MONUMENT",
    border: true,
    placements: [
      { map_id: "11", x: "0.6999320", y: "0.4393970" },
      { map_id: "12", x: 0.1, y: 0.2 },
    ],
  },
  {
    id: "42",
    name: "Sign 2",
    color: "invalid",
    pin_label: "S2",
    pin_shape: "pylon",
    border: false,
    placements: [{ map_id: "11", x: 1.5, y: 0.5 }],
  },
];

describe("Proposal map pins", () => {
  it("projects placements for the selected map into percentages", () => {
    expect(proposalMapPinsForSigns(signs, "11")).toEqual([
      {
        id: "41:0",
        label: "S1",
        color: "#DC2626",
        shape: "MONUMENT",
        xPercent: 69.9932,
        yPercent: 43.9397,
        border: true,
      },
    ]);
  });

  it("ignores invalid coordinates and out-of-range values", () => {
    expect(proposalMapPinsForSigns(signs, "12")).toEqual([
      {
        id: "41:1",
        label: "S1",
        color: "#DC2626",
        shape: "MONUMENT",
        xPercent: 10,
        yPercent: 20,
        border: true,
      },
    ]);
  });

  it("returns no pins without a selected map", () => {
    expect(proposalMapPinsForSigns(signs, null)).toEqual([]);
  });

  it("normalizes pin shapes the same way as the map editor, defaulting to WALL", () => {
    const shaped = [
      {
        id: "51",
        pin_shape: "DIAMOND",
        placements: [{ map_id: "11", x: 0.2, y: 0.3 }],
      },
      {
        id: "52",
        shape: "PYLON",
        placements: [{ map_id: "11", x: 0.4, y: 0.5 }],
      },
      {
        id: "53",
        pin_shape: "unknown",
        placements: [{ map_id: "11", x: 0.6, y: 0.7 }],
      },
    ];
    expect(
      proposalMapPinsForSigns(shaped, "11").map((pin) => pin.shape),
    ).toEqual(["DIAMOND", "PYLON", "WALL"]);
  });
});

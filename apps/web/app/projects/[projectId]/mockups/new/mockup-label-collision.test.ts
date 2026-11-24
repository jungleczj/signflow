import { describe, expect, it } from "vitest";

import { findClearLabelOffset } from "./mockup-label-collision";

describe("Overall dimension label collision placement", () => {
  it("moves the Overall label the shortest distance around the unit selector", () => {
    const offset = findClearLabelOffset({
      frame: { left: 0, top: 0, right: 360, bottom: 180 },
      label: { left: 120, top: 130, right: 240, bottom: 160 },
      obstacles: [
        { left: 230, top: 126, right: 360, bottom: 164 },
        { left: 0, top: 126, right: 80, bottom: 164 },
      ],
      gap: 8,
      inset: 8,
    });

    expect(offset).toEqual({ x: -18, y: 0, moved: true });
  });

  it("leaves the Overall label where it is when no control overlaps", () => {
    expect(
      findClearLabelOffset({
        frame: { left: 0, top: 0, right: 360, bottom: 180 },
        label: { left: 120, top: 130, right: 240, bottom: 160 },
        obstacles: [
          { left: 230, top: 20, right: 360, bottom: 50 },
          { left: 0, top: 126, right: 80, bottom: 164 },
        ],
        gap: 8,
        inset: 8,
      }),
    ).toEqual({ x: 0, y: 0, moved: false });
  });
});

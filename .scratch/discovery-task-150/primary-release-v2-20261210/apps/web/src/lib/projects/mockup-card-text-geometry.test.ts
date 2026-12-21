import { describe, expect, it } from "vitest";
import { readMockupCardTextGeometry } from "./mockup-card-text-geometry";

const bounds = { x: 0.1, y: 0.2, width: 0.6, height: 0.4 };

describe("public saved card text geometry", () => {
  it("projects only the text id and normalized bounds", () => {
    expect(
      readMockupCardTextGeometry([
        {
          id: "line-one",
          text: "Private text is not geometry",
          token: "private-token",
          underlayPath: "private-object-path",
          bounds: { ...bounds, underlayHash: "private-hash" },
        },
      ]),
    ).toEqual([{ id: "line-one", bounds }]);
    expect(readMockupCardTextGeometry([])).toEqual([]);
  });

  it.each([
    null,
    {},
    [null],
    [{ id: "line-one" }],
    [{ id: "", bounds }],
    [{ id: "x".repeat(101), bounds }],
    [{ id: "line-one", bounds: { ...bounds, x: -0.1 } }],
    [{ id: "line-one", bounds: { ...bounds, y: Number.NaN } }],
    [
      {
        id: "line-one",
        bounds: { ...bounds, width: Number.POSITIVE_INFINITY },
      },
    ],
    [{ id: "line-one", bounds: { ...bounds, height: 0 } }],
    [{ id: "line-one", bounds: { ...bounds, width: 0.95 } }],
    [{ id: "line-one", bounds: { ...bounds, height: 0.95 } }],
    [
      { id: "line-one", bounds },
      { id: "line-one", bounds },
    ],
    Array.from({ length: 21 }, (_, index) => ({ id: `line-${index}`, bounds })),
  ])("rejects malformed or ambiguous optional geometry: %j", (value) => {
    expect(readMockupCardTextGeometry(value)).toBeUndefined();
  });
});

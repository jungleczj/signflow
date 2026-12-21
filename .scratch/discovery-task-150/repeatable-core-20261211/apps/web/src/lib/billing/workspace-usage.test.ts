import { describe, expect, it } from "vitest";

import { parseWorkspaceUsage } from "./workspace-usage";

describe("parseWorkspaceUsage", () => {
  it("parses the object shape returned by a `returns jsonb` RPC (the real production shape)", () => {
    expect(parseWorkspaceUsage({ seats: 4, shop_locations: 15 })).toEqual({
      seats: 4,
      shop_locations: 15,
    });
  });

  it("still parses the array shape in case the RPC becomes `returns setof`", () => {
    expect(parseWorkspaceUsage([{ seats: 4, shop_locations: 15 }])).toEqual({
      seats: 4,
      shop_locations: 15,
    });
  });

  it("does not report seats=0 for a populated workspace given as an object", () => {
    // Regression: the old `Array.isArray(x) ? x[0] : null` made this 0.
    const usage = parseWorkspaceUsage({ seats: 4, shop_locations: 15 });
    expect(usage.seats).toBeGreaterThan(0);
    expect(usage.seats >= 3).toBe(true); // starter quota — must trip the gate
  });

  it("returns zeros for null, undefined or non-object values", () => {
    expect(parseWorkspaceUsage(null)).toEqual({ seats: 0, shop_locations: 0 });
    expect(parseWorkspaceUsage(undefined)).toEqual({ seats: 0, shop_locations: 0 });
    expect(parseWorkspaceUsage("nope")).toEqual({ seats: 0, shop_locations: 0 });
  });

  it("coerces numeric strings and clamps invalid counts to zero", () => {
    expect(parseWorkspaceUsage({ seats: "4", shop_locations: "2" })).toEqual({
      seats: 4,
      shop_locations: 2,
    });
    expect(parseWorkspaceUsage({ seats: -1, shop_locations: Number.NaN })).toEqual({
      seats: 0,
      shop_locations: 0,
    });
  });
});

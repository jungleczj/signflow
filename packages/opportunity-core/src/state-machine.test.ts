import { describe, expect, it } from "vitest";

import { transition } from "./state-machine";

describe("opportunity state transitions", () => {
  it.each([
    ["NEW", "REVIEW"],
    ["NEW", "REJECTED"],
    ["NEW", "SUPPRESSED"],
    ["REVIEW", "CONFIRMED"],
    ["REVIEW", "REJECTED"],
    ["REVIEW", "MERGED"],
    ["REVIEW", "SUPPRESSED"],
    ["CONFIRMED", "SUPPRESSED"],
  ] as const)("allows %s → %s", (from, to) => {
    expect(transition(from, to)).toEqual({ ok: true, stage: to });
  });

  it.each([
    ["CONFIRMED", "NEW"],
    ["REJECTED", "REVIEW"],
    ["MERGED", "CONFIRMED"],
    ["SUPPRESSED", "REVIEW"],
  ] as const)("rejects %s → %s", (from, to) => {
    expect(transition(from, to)).toEqual({
      ok: false,
      reason: "ILLEGAL_TRANSITION",
    });
  });
});

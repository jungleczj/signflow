import { it, expect } from "vitest";
import { signArea } from "./area";
it("uses decimal inches only after converting both lengths", () => {
  expect(signArea(["12", "6", "3", "0"])).toMatchObject({
    sqFt: 37.5,
    sqIn: 5400,
  });
  expect(signArea(["", "8.5", "", "11"])?.sqIn).toBe(93.5);
  expect(signArea(["1", "", "1", ""])?.sqM).toBeCloseTo(0.09290304, 8);
});
it("requires two positive finite dimensions, no markup, signs or exponents", () => {
  for (const bad of [
    "",
    "0",
    "1e8",
    "<2",
    "-1",
    "1/4",
    "7.4",
    "NaN",
    "Infinity",
    "100000000000000000000000000",
  ])
    expect(signArea([bad, "0", "1", ""])).toBeNull();
  expect(signArea(["2", "12", "1", ""])).toBeNull();
});

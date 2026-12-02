import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "./signature-hash";

describe("sha256Hex", () => {
  it("matches Node crypto for ASCII, unicode and binary input", () => {
    for (const value of [
      "",
      "abc",
      "Signflow Signature Ceremony",
      "招牌 😀",
    ]) {
      expect(sha256Hex(value)).toBe(
        createHash("sha256").update(value).digest("hex"),
      );
    }
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(sha256Hex(bytes)).toBe(
      createHash("sha256").update(bytes).digest("hex"),
    );
  });
});

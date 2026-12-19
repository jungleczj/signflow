import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  CreemWebhookSignatureError,
  verifyCreemWebhookSignature,
} from "./creem-signature";

const SECRET = "test_webhook_secret";

function sign(raw: string, secret = SECRET): string {
  return createHmac("sha256", secret).update(Buffer.from(raw)).digest("hex");
}

describe("verifyCreemWebhookSignature", () => {
  const raw = Buffer.from('{"id":"evt_1","eventType":"checkout.completed"}');

  it("accepts the exact raw body with a valid creem-signature", () => {
    expect(() =>
      verifyCreemWebhookSignature(raw, sign(raw.toString()), SECRET),
    ).not.toThrow();
  });

  it("rejects a re-serialized body", () => {
    const reformatted = JSON.stringify(JSON.parse(raw.toString()), null, 2);
    expect(() =>
      verifyCreemWebhookSignature(raw, sign(reformatted), SECRET),
    ).toThrowError(
      expect.objectContaining({ code: "CREEM_SIGNATURE_MISMATCH" }),
    );
  });

  it("rejects a missing or malformed signature header", () => {
    expect(() => verifyCreemWebhookSignature(raw, null, SECRET)).toThrowError(
      expect.objectContaining({ code: "CREEM_SIGNATURE_MISSING" }),
    );
    expect(() => verifyCreemWebhookSignature(raw, "abc", SECRET)).toThrowError(
      expect.objectContaining({ code: "CREEM_SIGNATURE_INVALID_FORMAT" }),
    );
  });

  it("rejects a signature made with another secret", () => {
    const header = sign(raw.toString(), "other_secret");
    expect(() => verifyCreemWebhookSignature(raw, header, SECRET)).toThrowError(
      CreemWebhookSignatureError,
    );
  });
});

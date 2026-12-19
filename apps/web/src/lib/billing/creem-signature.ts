/** CREEM webhook signature verification (HMAC-SHA256 over the raw body). */

import { createHmac, timingSafeEqual } from "node:crypto";

export class CreemWebhookSignatureError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "CreemWebhookSignatureError";
  }
}

const HEX_SHA256 = /^[0-9a-f]{64}$/;

/**
 * Verify `creem-signature` before parsing JSON or writing any local state.
 * The input must be the untouched request bytes; re-serialized JSON changes
 * whitespace and will fail the provider signature.
 */
export function verifyCreemWebhookSignature(
  raw: Uint8Array,
  signatureHeader: string | null,
  secret: string,
): void {
  if (!signatureHeader)
    throw new CreemWebhookSignatureError("CREEM_SIGNATURE_MISSING");
  const actual = signatureHeader.trim().toLowerCase();
  if (!HEX_SHA256.test(actual))
    throw new CreemWebhookSignatureError("CREEM_SIGNATURE_INVALID_FORMAT");

  const expected = createHmac("sha256", secret)
    .update(Buffer.from(raw))
    .digest("hex");
  const a = Buffer.from(actual, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b))
    throw new CreemWebhookSignatureError("CREEM_SIGNATURE_MISMATCH");
}

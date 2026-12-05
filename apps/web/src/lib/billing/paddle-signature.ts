/**
 * Paddle webhook signature verification (ADR-0003 gate 3).
 *
 * Paddle signs `ts + ":" + rawBody` with HMAC-SHA256 using the notification
 * destination's endpoint secret, and sends `ts`/`h1` in the Paddle-Signature
 * header. The raw body must be verified before JSON parsing or any mutation.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export type SignatureParts = Readonly<{ ts: string; h1: readonly string[] }>;

export class WebhookSignatureError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "WebhookSignatureError";
  }
}

export function parsePaddleSignature(
  header: string | null | undefined,
): SignatureParts {
  if (!header) throw new WebhookSignatureError("PADDLE_SIGNATURE_MISSING");
  const parts = new Map<string, string[]>();
  for (const segment of header.split(";")) {
    const index = segment.indexOf("=");
    if (index <= 0) continue;
    const key = segment.slice(0, index).trim();
    const value = segment.slice(index + 1).trim();
    const existing = parts.get(key) ?? [];
    existing.push(value);
    parts.set(key, existing);
  }
  const ts = parts.get("ts")?.[0];
  const h1 = parts.get("h1") ?? [];
  if (!ts || !/^\d+$/.test(ts))
    throw new WebhookSignatureError("PADDLE_SIGNATURE_TS_INVALID");
  if (h1.length === 0 || h1.some((value) => !/^[0-9a-f]+$/.test(value)))
    throw new WebhookSignatureError("PADDLE_SIGNATURE_H1_INVALID");
  return { ts, h1 };
}

function constantTimeHexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export interface VerifyOptions {
  /** Unix seconds. Injected so tests are deterministic. */
  nowSeconds?: () => number;
  /** Replay tolerance in seconds; Paddle SDK default is 5. */
  toleranceSeconds?: number;
}

export function verifyPaddleWebhookSignature(
  rawBody: Uint8Array | string,
  signatureHeader: string | null | undefined,
  secret: string,
  options: VerifyOptions = {},
): SignatureParts {
  const { ts, h1 } = parsePaddleSignature(signatureHeader);
  const tolerance = options.toleranceSeconds ?? 5;
  const now = options.nowSeconds
    ? options.nowSeconds()
    : Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(ts)) > tolerance)
    throw new WebhookSignatureError("PADDLE_SIGNATURE_EXPIRED");

  const payload = Buffer.concat([
    Buffer.from(`${ts}:`, "utf8"),
    typeof rawBody === "string"
      ? Buffer.from(rawBody, "utf8")
      : Buffer.from(rawBody),
  ]);
  const computed = createHmac("sha256", secret).update(payload).digest("hex");
  if (!h1.some((candidate) => constantTimeHexEqual(computed, candidate)))
    throw new WebhookSignatureError("PADDLE_SIGNATURE_MISMATCH");
  return { ts, h1 };
}

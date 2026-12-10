import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { readPaddleSandboxConfig } from "./paddle-config";
import {
  parsePaddleSignature,
  verifyPaddleWebhookSignature,
} from "./paddle-signature";

const SECRET = "pdl_ntfset_test_secret";
const NOW = 1_700_000_000;
const BODY = '{"event_type":"transaction.completed","data":{"id":"txn_1"}}';

function signature(body: string, ts: number = NOW, secret: string = SECRET) {
  const h1 = createHmac("sha256", secret).update(`${ts}:${body}`).digest("hex");
  return `ts=${ts};h1=${h1}`;
}

describe("paddle-config", () => {
  const valid = {
    PADDLE_SANDBOX_CLIENT_TOKEN: "test_client",
    PADDLE_SANDBOX_WEBHOOK_SECRET: SECRET,
  };

  it("reads sandbox credentials", () => {
    expect(readPaddleSandboxConfig(valid)).toMatchObject({
      clientToken: "test_client",
      webhookSecret: SECRET,
    });
  });

  it("does not read a price ID from the environment", () => {
    const config = readPaddleSandboxConfig({
      ...valid,
      PADDLE_SANDBOX_PRICE_ID: "pri_should_be_ignored",
    }) as Record<string, unknown>;
    expect(config).not.toHaveProperty("priceId");
  });

  it.each([
    [
      { ...valid, PADDLE_SANDBOX_CLIENT_TOKEN: undefined },
      "PADDLE_SANDBOX_CONFIG_MISSING",
    ],
    [
      { ...valid, PADDLE_SANDBOX_CLIENT_TOKEN: "live_client" },
      "PADDLE_SANDBOX_CLIENT_TOKEN_INVALID",
    ],
    [
      { ...valid, PADDLE_SANDBOX_WEBHOOK_SECRET: "wrong" },
      "PADDLE_SANDBOX_WEBHOOK_SECRET_INVALID",
    ],
    [
      { ...valid, PADDLE_SANDBOX_API_KEY: "pdl_live_abc" },
      "PADDLE_LIVE_KEY_NOT_ALLOWED",
    ],
  ])("rejects invalid config", (env, code) => {
    expect(() => readPaddleSandboxConfig(env)).toThrowError(
      expect.objectContaining({ code }),
    );
  });
});

describe("paddle-signature", () => {
  it("parses ts and h1", () => {
    expect(parsePaddleSignature(signature(BODY))).toMatchObject({
      ts: String(NOW),
    });
  });

  it("accepts a valid signature", () => {
    expect(
      verifyPaddleWebhookSignature(BODY, signature(BODY), SECRET, {
        nowSeconds: () => NOW,
      }),
    ).toMatchObject({ ts: String(NOW) });
  });

  it("accepts a Uint8Array raw body", () => {
    expect(
      verifyPaddleWebhookSignature(
        Buffer.from(BODY, "utf8"),
        signature(BODY),
        SECRET,
        { nowSeconds: () => NOW },
      ),
    ).toBeTruthy();
  });

  it("accepts multiple h1 values for key rotation", () => {
    const good = createHmac("sha256", SECRET)
      .update(`${NOW}:${BODY}`)
      .digest("hex");
    const header = `ts=${NOW};h1=${"f".repeat(64)};h1=${good}`;
    expect(
      verifyPaddleWebhookSignature(BODY, header, SECRET, {
        nowSeconds: () => NOW,
      }),
    ).toBeTruthy();
  });

  it.each([
    [null, "PADDLE_SIGNATURE_MISSING"],
    ["h1=abc", "PADDLE_SIGNATURE_TS_INVALID"],
    [`ts=${NOW};h1=xyz`, "PADDLE_SIGNATURE_H1_INVALID"],
  ])("rejects malformed header %s", (header, code) => {
    expect(() =>
      verifyPaddleWebhookSignature(BODY, header, SECRET, {
        nowSeconds: () => NOW,
      }),
    ).toThrowError(expect.objectContaining({ code }));
  });

  it("rejects a tampered body", () => {
    expect(() =>
      verifyPaddleWebhookSignature(BODY + " ", signature(BODY), SECRET, {
        nowSeconds: () => NOW,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: "PADDLE_SIGNATURE_MISMATCH",
      }),
    );
  });

  it("rejects a wrong secret", () => {
    expect(() =>
      verifyPaddleWebhookSignature(BODY, signature(BODY), "pdl_ntfset_other", {
        nowSeconds: () => NOW,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: "PADDLE_SIGNATURE_MISMATCH",
      }),
    );
  });

  it("rejects a replay outside tolerance", () => {
    expect(() =>
      verifyPaddleWebhookSignature(BODY, signature(BODY), SECRET, {
        nowSeconds: () => NOW + 6,
      }),
    ).toThrowError(
      expect.objectContaining({
        code: "PADDLE_SIGNATURE_EXPIRED",
      }),
    );
  });

  // ADR-0003 gate: 100 invalid signatures must produce zero writes. Here we
  // prove 100 tampered requests are all rejected before any parse/mutation.
  it("rejects 100 invalid signatures without a single verification pass", () => {
    let accepted = 0;
    for (let index = 0; index < 100; index += 1) {
      const tampered = `${BODY}${index}`;
      try {
        verifyPaddleWebhookSignature(tampered, signature(BODY), SECRET, {
          nowSeconds: () => NOW,
        });
        accepted += 1;
      } catch {
        // expected
      }
    }
    expect(accepted).toBe(0);
  });
});

import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { createPaddleCancelPort, PaddleCancelError } from "./paddle-cancel";

const SUB = "sub_" + "1".repeat(26);
const KEY = "pdl_sdbx_apikey_" + "a".repeat(26) + "_b".repeat(22) + "_A1F";

function ok(): Response {
  return new Response(JSON.stringify({ data: { id: SUB } }), { status: 200 });
}

describe("paddle cancel port", () => {
  it("calls the sandbox cancel endpoint with immediate effect and bearer auth", async () => {
    const fetchImpl = vi.fn(async () => ok());
    const port = createPaddleCancelPort(
      { PADDLE_SANDBOX_API_KEY: KEY },
      fetchImpl as unknown as typeof fetch,
    );
    await port.cancel(SUB);

    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://sandbox-api.paddle.com/subscriptions/${SUB}/cancel`);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      `Bearer ${KEY}`,
    );
    expect(JSON.parse(init.body as string)).toEqual({
      effective_from: "immediately",
    });
  });

  it("rejects a missing key before any network call", async () => {
    const fetchImpl = vi.fn(async () => ok());
    const port = createPaddleCancelPort({}, fetchImpl as unknown as typeof fetch);
    await expect(port.cancel(SUB)).rejects.toMatchObject({
      code: "PADDLE_API_KEY_MISSING",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a live key", async () => {
    const port = createPaddleCancelPort(
      { PADDLE_SANDBOX_API_KEY: "pdl_live_apikey_xyz" },
      (async () => ok()) as unknown as typeof fetch,
    );
    await expect(port.cancel(SUB)).rejects.toMatchObject({
      code: "PADDLE_LIVE_KEY_NOT_ALLOWED",
    });
  });

  it("rejects a malformed subscription id", async () => {
    const port = createPaddleCancelPort(
      { PADDLE_SANDBOX_API_KEY: KEY },
      (async () => ok()) as unknown as typeof fetch,
    );
    await expect(port.cancel("evil-id")).rejects.toBeInstanceOf(PaddleCancelError);
  });

  it("maps a provider error to a structured failure", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ error: { code: "conflict", detail: "already canceled" } }),
          { status: 409 },
        ),
    );
    const port = createPaddleCancelPort(
      { PADDLE_SANDBOX_API_KEY: KEY },
      fetchImpl as unknown as typeof fetch,
    );
    await expect(port.cancel(SUB)).rejects.toMatchObject({
      code: "CANCEL_FAILED:conflict",
    });
  });
});

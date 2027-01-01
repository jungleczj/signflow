import { createHash, createHmac, randomBytes } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as callback } from "../../../app/auth/callback/route";
import { GET as confirm } from "../../../app/auth/confirm/route";
import { POST as withdraw } from "../../../app/api/seo/withdraw/route";
import { POST as webhook } from "../../../app/api/billing/webhook/route";

const { auth, rpc, runtime } = vi.hoisted(() => ({
  auth: vi.fn(),
  rpc: vi.fn(),
  runtime: vi.fn(),
}));
vi.mock("../supabase/server", () => ({
  createServerSupabaseClient: () => ({
    auth: { exchangeCodeForSession: auth, verifyOtp: auth },
  }),
}));
vi.mock("../supabase/app-admin", () => ({
  createAppAdminSupabaseClient: () => ({
    rpc,
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      maybeSingle: async () => ({ data: null, error: null }),
    }),
  }),
}));
vi.mock("../billing/creem-runtime", () => ({
  readCreemRuntimeConfig: runtime,
}));
vi.mock("../billing/paddle-runtime", () => ({
  readPaddleRuntimeConfig: runtime,
}));

const origin = "https://signflow.cn";
const timestamp = (offset: number) =>
  new Date(Date.now() + offset).toISOString();
const key = randomBytes(32);
const granted = (path = "/") =>
  "sf_analytics_consent=granted; sf_seo_first_touch=" +
  encodeURIComponent(
    JSON.stringify({
      path,
      source: "linkedin",
      at: timestamp(-60000),
      privateValue: "ignored",
    }),
  );
const rpcResponse = (data: boolean, error: unknown = null) => ({
  abortSignal: async () => ({ data, error }),
});

beforeEach(() => {
  vi.stubEnv("SEO_ATTRIBUTION_ENABLED", "true");
  auth.mockResolvedValue({
    data: {
      user: {
        id: "actor",
        created_at: timestamp(-25000),
        email_confirmed_at: timestamp(-5000),
      },
    },
  });
  runtime.mockResolvedValue({ environment: "live", webhookSecret: key });
  rpc.mockReturnValue(rpcResponse(true));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("sign-up and consent withdrawal", () => {
  const login = (cookie = granted()) =>
    new NextRequest(
      origin + "/auth/callback?code=one&token_hash=two&type=email",
      { headers: { cookie } },
    );
  const revoke = (
    token?: string,
    consent = "denied",
    site = origin,
    linked = true,
  ) =>
    withdraw(
      new NextRequest(origin + "/api/seo/withdraw", {
        method: "POST",
        headers: {
          origin: site,
          cookie:
            "sf_analytics_consent=" +
            consent +
            (token === undefined ? "" : "; sf_seo_revoke=" + token) +
            (linked ? "; sf_seo_linked=1" : ""),
        },
      }),
    );

  it.each(["/solutions/compare", "/solutions/signflow-vs-vuely"])(
    "preserves the original comparison URL on confirmed sign-up from %s",
    async (path) => {
      await callback(login(granted(path)));
      expect(rpc).toHaveBeenCalledWith(
        "record_seo_signup",
        expect.objectContaining({ p_path: path }),
      );
    },
  );

  it("ignores unlisted comparison URLs even under a public prefix", async () => {
    await callback(login(granted("/solutions/signflow-vs-unknown")));
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([callback, confirm])(
    "binds only confirmed accounts, supports removal after logout",
    async (handler) => {
      const res = await handler(login());
      expect(res.headers.get("location")).toBe(origin + "/opportunities");
      const token = res.cookies.get("sf_seo_revoke");
      expect(token).toMatchObject({
        httpOnly: true,
        sameSite: "lax",
        secure: true,
        path: "/",
      });
      const digest = createHash("sha256").update(token!.value).digest("hex");
      expect(res.cookies.get("sf_seo_linked")?.value).toEqual("1");
      expect(rpc).toHaveBeenCalledWith("record_seo_signup", {
        p_actor: "actor",
        p_path: "/",
        p_source: "linkedin",
        p_touched_at: expect.any(String),
        p_revoke_hash: digest,
      });
      vi.stubEnv("SEO_ATTRIBUTION_ENABLED", "false");
      const out = await revoke(token!.value);
      expect(out.status).toBe(204);
      expect(rpc).toHaveBeenLastCalledWith("withdraw_seo_signup", {
        p_revoke_hash: digest,
      });
      expect(out.cookies.get("sf_seo_linked")?.value).toBe("");
      expect(out.cookies.get("sf_seo_revoke")?.value).toBe("");
    },
  );

  it("does not collect by default, on refusal, failed verification or repeat", async () => {
    await callback(login(granted().replace("granted", "denied")));
    await callback(login(granted() + "; sf_seo_linked=1"));
    auth.mockResolvedValueOnce({ error: {} });
    await confirm(login());
    vi.stubEnv("SEO_ATTRIBUTION_ENABLED", undefined);
    await callback(login());
    expect(rpc).not.toHaveBeenCalled();
  });

  it("does not override the first link or change sign-in on RPC failure", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    rpc
      .mockReturnValueOnce(rpcResponse(false))
      .mockReturnValueOnce(rpcResponse(false, "sensitive"));
    for (let i = 0; i < 2; i++) {
      const out = await confirm(login());
      expect(out.headers.get("location")).toBe(origin + "/opportunities");
      expect(out.cookies.get("sf_seo_revoke")).toBeUndefined();
    }
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      "[seo] Signup attribution unavailable",
    );
  });

  it("does not clear the link or claim success without its removal credential", async () => {
    for (const token of [undefined, "", "invalid"]) {
      const response = await revoke(token);
      expect(response.status).toBe(409);
      expect(response.headers.has("set-cookie")).toBe(false);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("clears residual cookies idempotently when no link exists", async () => {
    for (let i = 0; i < 2; i++) {
      const response = await revoke(undefined, "denied", origin, false);
      expect(response.status).toBe(204);
      expect(response.cookies.get("sf_seo_linked")?.value).toBe("");
      expect(response.cookies.get("sf_seo_revoke")?.value).toBe("");
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("blocks cross-origin or unrequested revocation and preserves retry state on failure", async () => {
    const token = randomBytes(32).toString("hex");
    expect(
      (await revoke(token, "denied", "https://other.example")).status,
    ).toBe(403);
    expect((await revoke(token, "granted")).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockReturnValueOnce(rpcResponse(false, "transient"));
    const res = await revoke(token);
    expect(res.status).toBe(503);
    expect(res.headers.has("set-cookie")).toBe(false);
  });
});

describe.each(["paddle", "creem"])(
  "%s attribution after signature verification",
  (provider) => {
    function notify(valid = true) {
      const paddle = provider === "paddle";
      const body = JSON.stringify(
        paddle
          ? {
              event_id: "evt_one",
              event_type: "transaction.completed",
              occurred_at: timestamp(-1000),
              data: {
                id: "txn_one",
                status: "completed",
                subscription_id: "sub_one",
                currency_code: "USD",
                payments: [{ status: "captured", amount: "99" }],
              },
            }
          : {
              id: "evt_one",
              eventType: "subscription.paid",
              created_at: Date.now() - 1000,
              object: {
                id: "sub_one",
                last_transaction: {
                  id: "tran_one",
                  amount_paid: 99,
                  status: "paid",
                  currency: "USD",
                },
              },
            },
      );
      const time = Math.floor(Date.now() / 1000);
      const digest = createHmac("sha256", key)
        .update((paddle ? time + ":" : "") + body)
        .digest("hex");
      const signature = paddle ? "ts=" + time + ";h1=" + digest : digest;
      return webhook(
        new NextRequest(origin + "/api/billing/webhook", {
          method: "POST",
          body: valid ? body : body + " ",
          headers: { [provider + "-signature"]: signature },
        }),
      );
    }
    it("ignores bad signatures, sandbox traffic and disabled collection", async () => {
      expect((await notify(false)).status).toBe(400);
      runtime.mockResolvedValueOnce({
        environment: "sandbox",
        webhookSecret: key,
      });
      expect((await notify()).status).toBe(200);
      vi.stubEnv("SEO_ATTRIBUTION_ENABLED", undefined);
      expect((await notify()).status).toBe(200);
      expect(rpc).not.toHaveBeenCalled();
    });
    it("accepts a renewal without checkout metadata and preserves the projection outcome", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      rpc.mockReturnValueOnce(rpcResponse(false, "sensitive"));
      const res = await notify();
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        status: "ignored",
        reason: "NO_CHECKOUT_REFERENCE",
      });
      expect(rpc).toHaveBeenCalledWith(
        "record_seo_receipt",
        expect.objectContaining({
          p_event: "evt_one",
          p_provider: provider,
          p_subscription: "sub_one",
          p_amount_cents: 99,
        }),
      );
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        "[seo] Receipt attribution unavailable",
      );
    });
  },
);

import { describe, expect, it, vi } from "vitest";

import { PRICING_DEFAULT_VALUES } from "../../../app/settings/pricing-settings";
import {
  readPricingSettings,
  savePricingSettings,
  validPricingBookValues,
} from "./pricing-settings-http";

const actorUserId = "00000000-0000-4000-8000-000000000001";
const idempotencyKey = "00000000-0000-4000-8000-000000000002";
const deps = () => ({
  verifiedActorUserId: vi.fn(async () => actorUserId),
  readBook: vi.fn(async () => ({ values: null, version: 0 })),
  saveBook: vi.fn(async () => ({ values: PRICING_DEFAULT_VALUES, version: 1 })),
});
const request = (body: unknown) =>
  new Request("http://localhost/api/pricing-settings", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

describe("organization pricing settings HTTP", () => {
  it("reads an unconfigured book as empty rather than the preview defaults", async () => {
    const result = await readPricingSettings(deps());
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ values: null, version: 0 });
  });

  it("rejects requests without a verified actor", async () => {
    const dependencies = deps();
    dependencies.verifiedActorUserId.mockResolvedValue(null as never);
    const result = await savePricingSettings(
      request({
        values: PRICING_DEFAULT_VALUES,
        expectedVersion: 0,
        idempotencyKey,
      }),
      dependencies,
    );
    expect(result.status).toBe(401);
    expect(dependencies.saveBook).not.toHaveBeenCalled();
  });

  it("rejects absent fields, negative prices, and fractional module counts", () => {
    expect(
      validPricingBookValues({ ...PRICING_DEFAULT_VALUES, baseRate: "-1" }),
    ).toBe(false);
    expect(
      validPricingBookValues({
        ...PRICING_DEFAULT_VALUES,
        modulesPerLetter: "1.5",
      }),
    ).toBe(false);
    expect(validPricingBookValues({ baseRate: "26" })).toBe(false);
  });

  it("passes explicit version and idempotency to the authorized save port", async () => {
    const dependencies = deps();
    const result = await savePricingSettings(
      request({
        values: PRICING_DEFAULT_VALUES,
        expectedVersion: 0,
        idempotencyKey,
      }),
      dependencies,
    );
    expect(result.status).toBe(200);
    expect(dependencies.saveBook).toHaveBeenCalledWith({
      values: PRICING_DEFAULT_VALUES,
      expectedVersion: 0,
      idempotencyKey,
      actorUserId,
    });
  });

  it("surfaces an optimistic version conflict", async () => {
    const dependencies = deps();
    dependencies.saveBook.mockRejectedValue({ code: "40001" });
    const result = await savePricingSettings(
      request({
        values: PRICING_DEFAULT_VALUES,
        expectedVersion: 0,
        idempotencyKey,
      }),
      dependencies,
    );
    expect(result.status).toBe(409);
    expect(await result.json()).toEqual({ code: "PRICING_VERSION_CONFLICT" });
  });

  it("rejects a cross-origin browser write before accessing the book", async () => {
    const dependencies = deps();
    const result = await savePricingSettings(
      new Request("http://localhost/api/pricing-settings", {
        method: "PUT",
        headers: {
          origin: "https://other.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          values: PRICING_DEFAULT_VALUES,
          expectedVersion: 0,
          idempotencyKey,
        }),
      }),
      dependencies,
    );
    expect(result.status).toBe(403);
    expect(dependencies.verifiedActorUserId).not.toHaveBeenCalled();
    expect(dependencies.saveBook).not.toHaveBeenCalled();
  });
});

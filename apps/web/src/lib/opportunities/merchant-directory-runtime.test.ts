import { describe, expect, it } from "vitest";
import { createMerchantDirectoryRuntime } from "./merchant-directory-runtime";

const item = {
  id: "op-one",
  organizationId: "org-one",
  businessName: "QA Cafe",
  address: "100 Main St",
  evidence: [
    { sourceKey: "austin.construction_permits.commercial", recordId: "1" },
  ],
};

describe("directory background read lifecycle", () => {
  it("returns pending and reuses one job until actual public results arrive", async () => {
    let finish!: (value: { results: [] }) => void;
    let calls = 0;
    const runtime = createMerchantDirectoryRuntime({
      research: async () => {
        calls++;
        return new Promise((resolve) => {
          finish = resolve;
        });
      },
    });
    const signal = new AbortController().signal;
    expect(await runtime.lookup([item], signal)).toMatchObject({
      pending: true,
      results: [],
    });
    expect(await runtime.lookup([item], signal)).toMatchObject({
      pending: true,
    });
    expect(calls).toBe(1);
    finish({ results: [] });
    await Promise.resolve();
    await Promise.resolve();
    expect(await runtime.lookup([item], signal)).toMatchObject({
      pending: false,
      results: [],
    });
  });
  it("does not reuse a cached job across organizations and rejects mixed input", async () => {
    let calls = 0;
    const runtime = createMerchantDirectoryRuntime({
      research: async () => {
        calls++;
        return { results: [] };
      },
    });
    await runtime.lookup([item], new AbortController().signal);
    await runtime.lookup(
      [{ ...item, organizationId: "org-two" }],
      new AbortController().signal,
    );
    expect(calls).toBe(2);
    await expect(
      runtime.lookup(
        [item, { ...item, id: "op-two", organizationId: "org-two" }],
        new AbortController().signal,
      ),
    ).rejects.toThrow("MERCHANT_CONTACTS_INPUT_INVALID");
  });
});

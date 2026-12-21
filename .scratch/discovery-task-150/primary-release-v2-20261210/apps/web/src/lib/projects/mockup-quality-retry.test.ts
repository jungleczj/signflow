import { afterEach, describe, expect, it, vi } from "vitest";
import type { MockupModelProfile } from "./mockup-generation-provider";
import { createMockupQualityRetry } from "./mockup-quality-retry";

const NOW = Date.parse("2026-11-22T00:00:00Z");
const profile: MockupModelProfile = {
  routeKey: "image.mockup.generate",
  provider: "GOOGLE",
  modelId: "fixture-image-model",
  status: "APPROVED",
  evaluatedAt: "2026-11-01T00:00:00Z",
  endpoint:
    "https://generativelanguage.googleapis.com/v1beta/models/fixture-image-model:generateContent",
  timeoutMs: 180_000,
  maxInputBytes: 1_000_000,
  maxOutputBytes: 1_000_000,
  unitCostMicros: 100_000,
  fallbackMaxUnitCostMicros: 220_000,
};

function setup(
  overrides: Partial<MockupModelProfile> = {},
  remainingMs = 60_000,
) {
  vi.spyOn(Date, "now").mockReturnValue(NOW);
  const costByMode = {
    DAY: { estimatedCostMicros: 100_000, hasUnknownCost: false },
    NIGHT: { estimatedCostMicros: 100_000, hasUnknownCost: false },
  };
  const events: { mode: "DAY" | "NIGHT"; code: string }[] = [];
  const retry = createMockupQualityRetry({
    profile: { ...profile, ...overrides },
    deadlineAt: NOW + remainingMs,
    costByMode,
    onRetry: (event) => {
      events.push(event);
    },
  });
  return { retry, costByMode, events };
}

afterEach(() => vi.restoreAllMocks());

describe("bounded mockup quality regeneration", () => {
  it("reruns a rejected quality result without changing a successful value", async () => {
    const { retry, events } = setup();
    const accepted = { hash: "accepted-result" };
    let calls = 0;
    const result = await retry.run("DAY", async () => {
      calls += 1;
      if (calls === 1) throw new Error("MOCKUP_DAY_SCENE_NOT_TRANSFORMED");
      return accepted;
    });
    expect(result).toBe(accepted);
    expect(calls).toBe(2);
    expect(events).toEqual([
      { mode: "DAY", code: "MOCKUP_DAY_SCENE_NOT_TRANSFORMED" },
    ]);
  });

  it("shares one extra request across DAY and NIGHT", async () => {
    const { retry, events } = setup();
    let dayCalls = 0;
    await retry.run("DAY", async () => {
      dayCalls += 1;
      if (dayCalls === 1) throw new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT");
    });
    const nightError = new Error("MOCKUP_NIGHT_SCENE_UNCHANGED");
    let nightCalls = 0;
    await expect(
      retry.run("NIGHT", async () => {
        nightCalls += 1;
        throw nightError;
      }),
    ).rejects.toBe(nightError);
    expect(dayCalls).toBe(2);
    expect(nightCalls).toBe(1);
    expect(events).toHaveLength(1);
  });

  it("stops after the second rejection and preserves its original error", async () => {
    const { retry, events } = setup();
    const errors = [
      new Error("MOCKUP_OUTPUT_ASPECT_INVALID"),
      new Error("MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT"),
    ];
    let calls = 0;
    await expect(
      retry.run("DAY", async () => {
        throw errors[calls++];
      }),
    ).rejects.toBe(errors[1]);
    expect(calls).toBe(2);
    expect(events).toHaveLength(1);
  });

  it("does not consume the shared retry on a first-pass success", async () => {
    const { retry } = setup();
    await expect(retry.run("DAY", async () => "day-ready")).resolves.toBe(
      "day-ready",
    );
    let calls = 0;
    await expect(
      retry.run("NIGHT", async () => {
        calls += 1;
        if (calls === 1) throw new Error("MOCKUP_NIGHT_SIGN_NOT_LIT");
        return "night-ready";
      }),
    ).resolves.toBe("night-ready");
    expect(calls).toBe(2);
  });

  it.each([
    "MOCKUP_OUTPUT_ASPECT_INVALID",
    "MOCKUP_OUTPUT_INVALID",
    "MOCKUP_ENVIRONMENT_STRUCTURE_DRIFT",
    "MOCKUP_DAY_SCENE_NOT_TRANSFORMED",
    "MOCKUP_NIGHT_SCENE_UNCHANGED",
    "MOCKUP_NIGHT_SIGN_NOT_LIT",
    "MOCKUP_NIGHT_LIGHT_NOT_LOCALIZED",
    "MOCKUP_SIGN_FACE_COLOR_MISMATCH",
  ])("permits only an explicit worker quality rejection: %s", async (code) => {
    const { retry } = setup();
    let calls = 0;
    await expect(
      retry.run("DAY", async () => {
        if (++calls === 1) throw new Error(code);
        return "ready";
      }),
    ).resolves.toBe("ready");
    expect(calls).toBe(2);
  });

  it.each([
    "MOCKUP_PROVIDER_RATE_LIMITED",
    "MOCKUP_PROVIDER_TIMEOUT",
    "MOCKUP_PROVIDER_REQUEST_FAILED",
    "MOCKUP_PROVIDER_OUTPUT_INVALID",
    "MOCKUP_PROVIDER_FAILED",
    "MOCKUP_PROVIDER_PAYMENT_REQUIRED",
    "MOCKUP_ASSET_INVALID",
    "MOCKUP_MODEL_NOT_APPROVED",
    "MOCKUP_SOURCE_STALE",
    "MOCKUP_JOB_STALE",
    "MOCKUP_CARD_BASE_INVALID",
    "MOCKUP_STORAGE_FAILED",
    "MOCKUP_SIGN_COLOR_REVIEW_REQUIRED",
    "MOCKUP_NIGHT_SIGN_REVIEW_REQUIRED",
    "MOCKUP_SIGN_PRESENCE_REVIEW_REQUIRED",
    "MOCKUP_WORKER_DEADLINE",
  ])("does not issue another paid request for %s", async (code) => {
    const { retry, events } = setup();
    const error = new Error(code);
    let calls = 0;
    await expect(
      retry.run("DAY", async () => {
        calls += 1;
        throw error;
      }),
    ).rejects.toBe(error);
    expect(calls).toBe(1);
    expect(events).toEqual([]);
  });

  it.each<Partial<MockupModelProfile>>([
    { status: "PENDING_EVALUATION", evaluatedAt: null },
    { evaluatedAt: null },
    { evaluatedAt: "invalid" },
    { evaluatedAt: "2026-11-23T00:00:00Z" },
    { unitCostMicros: null },
    { unitCostMicros: -1 },
    { unitCostMicros: Number.NaN },
    { unitCostMicros: Number.POSITIVE_INFINITY },
    { unitCostMicros: 0.1 },
    { unitCostMicros: Number.MAX_SAFE_INTEGER + 1 },
    { fallbackMaxUnitCostMicros: undefined },
    { fallbackMaxUnitCostMicros: -1 },
    { fallbackMaxUnitCostMicros: Number.POSITIVE_INFINITY },
    { fallbackMaxUnitCostMicros: 0.1 },
    { fallbackMaxUnitCostMicros: 199_999 },
  ])(
    "requires reviewed, known and affordable model pricing (%j)",
    async (overrides) => {
      const { retry, events } = setup(overrides);
      const error = new Error("MOCKUP_OUTPUT_ASPECT_INVALID");
      let calls = 0;
      await expect(
        retry.run("DAY", async () => {
          calls += 1;
          throw error;
        }),
      ).rejects.toBe(error);
      expect(calls).toBe(1);
      expect(events).toEqual([]);
    },
  );

  it("uses the live accumulated cost after the rejected attempt", async () => {
    const { retry, costByMode, events } = setup();
    const error = new Error("MOCKUP_DAY_SCENE_NOT_TRANSFORMED");
    let calls = 0;
    await expect(
      retry.run("DAY", async () => {
        calls += 1;
        costByMode.DAY.estimatedCostMicros += 100_000;
        throw error;
      }),
    ).rejects.toBe(error);
    expect(calls).toBe(1);
    expect(events).toEqual([]);
  });

  it.each([
    { estimatedCostMicros: 0, hasUnknownCost: true },
    { estimatedCostMicros: -1, hasUnknownCost: false },
    { estimatedCostMicros: Number.NaN, hasUnknownCost: false },
    { estimatedCostMicros: Number.MAX_SAFE_INTEGER + 1, hasUnknownCost: false },
  ])("does not retry unaccounted or invalid mode costs (%j)", async (state) => {
    const { retry, costByMode } = setup();
    Object.assign(costByMode.DAY, state);
    const error = new Error("MOCKUP_DAY_SCENE_NOT_TRANSFORMED");
    let calls = 0;
    await expect(
      retry.run("DAY", async () => {
        calls += 1;
        throw error;
      }),
    ).rejects.toBe(error);
    expect(calls).toBe(1);
  });

  it("reserves later necessary requests before permitting a scene retry", async () => {
    const { retry, events } = setup();
    const error = new Error("MOCKUP_DAY_SCENE_NOT_TRANSFORMED");
    let calls = 0;
    await expect(
      retry.run(
        "DAY",
        async () => {
          calls += 1;
          throw error;
        },
        1,
      ),
    ).rejects.toBe(error);
    expect(calls).toBe(1);
    expect(events).toEqual([]);
  });

  it("allows the exact remaining monetary reserve", async () => {
    const { retry, costByMode } = setup({
      unitCostMicros: 60_000,
      fallbackMaxUnitCostMicros: 180_000,
    });
    costByMode.DAY.estimatedCostMicros = 60_000;
    let calls = 0;
    await expect(
      retry.run(
        "DAY",
        async () => {
          if (++calls === 1)
            throw new Error("MOCKUP_DAY_SCENE_NOT_TRANSFORMED");
          return "ready";
        },
        1,
      ),
    ).resolves.toBe("ready");
    expect(calls).toBe(2);
  });

  it.each([-1, 0.5, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER])(
    "rejects invalid or overflowing future request reserves %s",
    async (reserveRequests) => {
      const { retry } = setup();
      const error = new Error("MOCKUP_DAY_SCENE_NOT_TRANSFORMED");
      let calls = 0;
      await expect(
        retry.run(
          "DAY",
          async () => {
            calls += 1;
            throw error;
          },
          reserveRequests,
        ),
      ).rejects.toBe(error);
      expect(calls).toBe(1);
    },
  );

  it("does not spend another mode's budget", async () => {
    const { retry, costByMode } = setup();
    costByMode.NIGHT.hasUnknownCost = true;
    let calls = 0;
    await expect(
      retry.run("DAY", async () => {
        if (++calls === 1) throw new Error("MOCKUP_OUTPUT_INVALID");
        return "ready";
      }),
    ).resolves.toBe("ready");
    expect(calls).toBe(2);
  });

  it.each([0, 20_000, 20_999, Number.NaN, Number.POSITIVE_INFINITY])(
    "preserves completion headroom when %s ms remains",
    async (remainingMs) => {
      const { retry, events } = setup({}, remainingMs);
      const error = new Error("MOCKUP_NIGHT_SCENE_UNCHANGED");
      let calls = 0;
      await expect(
        retry.run("NIGHT", async () => {
          calls += 1;
          throw error;
        }),
      ).rejects.toBe(error);
      expect(calls).toBe(1);
      expect(events).toEqual([]);
    },
  );

  it("allows at least one second of request time beyond completion headroom", async () => {
    const { retry } = setup({}, 21_000);
    let calls = 0;
    await expect(
      retry.run("DAY", async () => {
        if (++calls === 1) throw new Error("MOCKUP_OUTPUT_INVALID");
        return "ready";
      }),
    ).resolves.toBe("ready");
    expect(calls).toBe(2);
  });

  it("does not replace the QA error or spend when the retry observer fails", async () => {
    vi.spyOn(Date, "now").mockReturnValue(NOW);
    const error = new Error("MOCKUP_OUTPUT_INVALID");
    const retry = createMockupQualityRetry({
      profile,
      deadlineAt: NOW + 60_000,
      costByMode: {
        DAY: { estimatedCostMicros: 0, hasUnknownCost: false },
        NIGHT: { estimatedCostMicros: 0, hasUnknownCost: false },
      },
      onRetry: () => {
        throw new Error("observer failed");
      },
    });
    let calls = 0;
    await expect(
      retry.run("DAY", async () => {
        calls += 1;
        throw error;
      }),
    ).rejects.toBe(error);
    expect(calls).toBe(1);
  });
});

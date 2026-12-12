import { expect, it, vi } from "vitest";
import { runMockupWithLocalContinuation } from "./mockup-local-continuation";

const input = {
  jobId: "51",
  traceId: "trace-51",
  development: false,
  deadlineAt: Number.POSITIVE_INFINITY,
};
it.each([true, false])(
  "awaits up to three rounds of the same job (dev=%s)",
  async (development) => {
    const execute = vi
      .fn()
      .mockResolvedValueOnce("QUEUED")
      .mockResolvedValueOnce("QUEUED")
      .mockResolvedValueOnce("SUCCEEDED");
    const result = await runMockupWithLocalContinuation({
      ...input,
      development,
      execute,
    });
    expect(execute.mock.calls).toEqual(Array(3).fill(["51", "trace-51"]));
    expect(result).toBe("SUCCEEDED");
  },
);

it.each(["SKIPPED", "FAILED", "MANUAL_REVIEW", "SUCCEEDED"] as const)(
  "never restarts %s",
  async (status) => {
    const execute = vi.fn(async () => status);
    await expect(
      runMockupWithLocalContinuation({ ...input, execute }),
    ).resolves.toBe(status);
    expect(execute).toHaveBeenCalledOnce();
  },
);

it("never guesses the result of a lost callback", async () => {
  const execute = vi.fn().mockRejectedValue(new Error("lost"));
  await expect(
    runMockupWithLocalContinuation({ ...input, execute }),
  ).rejects.toThrow("lost");
  expect(execute).toHaveBeenCalledOnce();
});

it("does not run a fourth round even with a stale database", async () => {
  const execute = vi.fn(async () => "QUEUED" as const);
  await runMockupWithLocalContinuation({
    ...input,
    execute,
    development: true,
  });
  expect(execute).toHaveBeenCalledTimes(3);
});

it("hands slow jobs back to an authorized request with a fresh time budget", async () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(0);
  try {
    const execute = vi.fn(async () => {
      now.mockReturnValue(185_000);
      return "QUEUED" as const;
    });
    await expect(
      runMockupWithLocalContinuation({
        ...input,
        execute,
        deadlineAt: 270_000,
      }),
    ).resolves.toBe("QUEUED");
    expect(execute).toHaveBeenCalledOnce();
  } finally {
    now.mockRestore();
  }
});

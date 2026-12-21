import { expect, it, vi } from "vitest";
import { runMockupWithLocalContinuation } from "./mockup-local-continuation";

it("runs only the started job through three queued attempts and a bounded fallback", async () => {
  const callbacks: Array<() => void> = [];
  const execute = vi.fn()
    .mockResolvedValueOnce("QUEUED")
    .mockResolvedValueOnce("QUEUED")
    .mockResolvedValueOnce("QUEUED")
    .mockResolvedValueOnce("SUCCEEDED");
  const errors: unknown[] = [];
  const result = await runMockupWithLocalContinuation({
    jobId: "51", traceId: "trace-51", development: true,
    execute, onError: (error) => errors.push(error),
    schedule: (callback) => { callbacks.push(callback); },
  });
  expect(result).toBe("QUEUED");
  for (let index = 0; index < 3; index += 1) {
    expect(callbacks).toHaveLength(index + 1);
    callbacks[index]!();
    await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(index + 2));
  }
  expect(callbacks).toHaveLength(3);
  expect(execute.mock.calls.every(([jobId, traceId]) =>
    jobId === "51" && traceId === "trace-51")).toBe(true);
  expect(errors).toEqual([]);
});

it("does not start a queued retry from a production callback", async () => {
  const schedule = vi.fn();
  const execute = vi.fn(async () => "QUEUED" as const);
  expect(await runMockupWithLocalContinuation({
    jobId: "51", traceId: "trace-51", development: false,
    execute, onError: vi.fn(), schedule,
  })).toBe("QUEUED");
  expect(schedule).not.toHaveBeenCalled();
});

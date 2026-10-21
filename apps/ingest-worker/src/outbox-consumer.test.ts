import { describe, expect, it, vi } from "vitest";

import { deliverOutboxMessage } from "./outbox-consumer";

const message = {
  id: "outbox-1",
  topic: "SignalObserved",
  attempts: 0,
  payload: {
    organizationId: "org-1",
    signalId: "signal-1",
    traceId: "trace-1",
  },
} as const;

describe("outbox delivery", () => {
  it("marks a successful message published once", async () => {
    const publish = vi.fn(async () => undefined);
    const markPublished = vi.fn(async () => undefined);
    const markFailed = vi.fn(async () => undefined);

    await deliverOutboxMessage(message, {
      publish,
      markPublished,
      markFailed,
    });

    expect(publish).toHaveBeenCalledTimes(1);
    expect(markPublished).toHaveBeenCalledWith("outbox-1");
    expect(markFailed).not.toHaveBeenCalled();
  });

  it("records failure once and refuses a fourth attempt", async () => {
    const publish = vi.fn(async () => {
      throw new Error("BROKER_UNAVAILABLE");
    });
    const markFailed = vi.fn(async () => undefined);
    const ports = {
      publish,
      markPublished: vi.fn(async () => undefined),
      markFailed,
    };

    await expect(deliverOutboxMessage(message, ports)).rejects.toThrow(
      "BROKER_UNAVAILABLE",
    );
    expect(markFailed).toHaveBeenCalledWith(
      "outbox-1",
      "OUTBOX_PUBLISH_FAILED",
    );

    await expect(
      deliverOutboxMessage({ ...message, attempts: 3 }, ports),
    ).rejects.toThrow("OUTBOX_RETRY_EXHAUSTED");
    expect(publish).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it, vi } from "vitest";

vi.mock("../supabase/browser", () => ({
  createBrowserSupabaseClient: vi.fn(),
}));

import { createBrowserSupabaseClient } from "../supabase/browser";
import { subscribeMockupJobTerminal } from "./mockup-job-notification";

describe("mockup job terminal notification", () => {
  it("uses a private job channel and only wakes for the matching terminal job", async () => {
    let onBroadcast: ((message: { payload: unknown }) => void) | undefined;
    let onStatus: ((status: string) => void) | undefined;
    const channel = {
      on: vi.fn((_type, _filter, handler) => {
        onBroadcast = handler;
        return channel;
      }),
      subscribe: vi.fn((handler) => {
        onStatus = handler;
        return channel;
      }),
    };
    const removeChannel = vi.fn(async () => "ok");
    const client = { channel: vi.fn(() => channel), removeChannel };
    vi.mocked(createBrowserSupabaseClient).mockReturnValue(client as never);
    const wake = vi.fn();
    const connection = vi.fn();

    const stop = subscribeMockupJobTerminal("76", wake, connection);
    expect(client.channel).toHaveBeenCalledWith("mockup-job:76", {
      config: { private: true },
    });
    expect(channel.on).toHaveBeenCalledWith(
      "broadcast",
      { event: "terminal" },
      expect.any(Function),
    );
    onStatus?.("SUBSCRIBED");
    expect(connection).toHaveBeenLastCalledWith(true);
    expect(wake).toHaveBeenCalledTimes(1);
    onBroadcast?.({ payload: { jobId: "77", status: "SUCCEEDED" } });
    onBroadcast?.({ payload: { jobId: "76", status: "RUNNING" } });
    expect(wake).toHaveBeenCalledTimes(1);
    onBroadcast?.({ payload: { jobId: "76", status: "SUCCEEDED" } });
    expect(wake).toHaveBeenCalledTimes(2);
    onStatus?.("CLOSED");
    expect(connection).toHaveBeenLastCalledWith(false);
    stop();
    expect(removeChannel).toHaveBeenCalledWith(channel);
  });

  it("rejects malformed job identifiers before subscribing", () => {
    expect(() => subscribeMockupJobTerminal("../76", vi.fn(), vi.fn())).toThrow(
      "MOCKUP_JOB_ID_INVALID",
    );
  });
});

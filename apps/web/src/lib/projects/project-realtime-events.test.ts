import { describe, expect, it, vi } from "vitest";

vi.mock("../supabase/browser", () => ({
  createBrowserSupabaseClient: vi.fn(),
}));
vi.mock("./project-artifacts-events", () => ({
  publishProjectArtifactChange: vi.fn(),
}));

import { createBrowserSupabaseClient } from "../supabase/browser";
import { subscribeProjectRealtimeChange } from "./project-realtime-events";
import { publishProjectArtifactChange } from "./project-artifacts-events";

const PROJECT_ID = "12";

describe("project realtime status updates", () => {
  it("subscribes privately and wakes only for matching project events", () => {
    let onBroadcast: ((message: { payload: unknown }) => void) | undefined;
    let onSubscribe: ((status: string) => void) | undefined;
    const channel = {
      on: vi.fn((_type, _filter, handler) => {
        onBroadcast = handler;
        return channel;
      }),
      subscribe: vi.fn((handler) => {
        onSubscribe = handler;
        return channel;
      }),
    };
    const removeChannel = vi.fn(async () => "ok");
    const client = { channel: vi.fn(() => channel), removeChannel };
    vi.mocked(createBrowserSupabaseClient).mockReturnValue(client as never);
    const onWake = vi.fn();
    vi.mocked(publishProjectArtifactChange).mockClear();

    const stop = subscribeProjectRealtimeChange(PROJECT_ID, onWake);

    expect(client.channel).toHaveBeenCalledWith("project-artifacts:12", {
      config: { private: true },
    });
    expect(channel.on).toHaveBeenCalledWith(
      "broadcast",
      { event: "project-updated" },
      expect.any(Function),
    );

    onBroadcast?.({ payload: { projectId: "99" } });
    onBroadcast?.({ payload: { projectId: Number(PROJECT_ID) } });
    expect(onWake).not.toHaveBeenCalled();
    expect(publishProjectArtifactChange).not.toHaveBeenCalled();

    onBroadcast?.({ payload: { projectId: PROJECT_ID } });
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(publishProjectArtifactChange).toHaveBeenCalledWith(PROJECT_ID);

    onSubscribe?.("SUBSCRIBED");
    expect(onWake).toHaveBeenCalledTimes(2);
    expect(publishProjectArtifactChange).toHaveBeenCalledTimes(2);

    stop();
    expect(removeChannel).toHaveBeenCalledWith(channel);
  });

  it("ignores malformed project identifiers", () => {
    const client = { channel: vi.fn(), removeChannel: vi.fn() };
    vi.mocked(createBrowserSupabaseClient).mockReturnValue(client as never);

    const stop = subscribeProjectRealtimeChange("../invalid", vi.fn());

    expect(client.channel).not.toHaveBeenCalled();
    stop();
  });
});

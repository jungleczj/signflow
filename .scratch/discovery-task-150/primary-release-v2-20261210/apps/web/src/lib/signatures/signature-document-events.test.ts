import { describe, expect, it, vi } from "vitest";

vi.mock("../supabase/browser", () => ({
  createBrowserSupabaseClient: vi.fn(),
}));

import { createBrowserSupabaseClient } from "../supabase/browser";
import { subscribeSignatureDocumentUpdate } from "./signature-document-events";

const CEREMONY_ID = "9a90e23d-8c74-4c53-abd4-8fd709748423";

describe("signature document realtime updates", () => {
  it("subscribes to the ceremony channel and wakes only for matching events", () => {
    let onBroadcast: ((message: { payload: unknown }) => void) | undefined;
    const channel = {
      on: vi.fn((_type, _filter, handler) => {
        onBroadcast = handler;
        return channel;
      }),
      subscribe: vi.fn(() => channel),
    };
    const removeChannel = vi.fn(async () => "ok");
    const client = { channel: vi.fn(() => channel), removeChannel };
    vi.mocked(createBrowserSupabaseClient).mockReturnValue(client as never);
    const onUpdate = vi.fn();

    const stop = subscribeSignatureDocumentUpdate(CEREMONY_ID, onUpdate);

    expect(client.channel).toHaveBeenCalledWith(
      `signature-document:${CEREMONY_ID}`,
    );
    expect(channel.on).toHaveBeenCalledWith(
      "broadcast",
      { event: "document-updated" },
      expect.any(Function),
    );

    onBroadcast?.({ payload: { ceremonyId: CEREMONY_ID, kind: "OTHER" } });
    onBroadcast?.({
      payload: {
        ceremonyId: "00000000-0000-4000-8000-000000000000",
        kind: "ORIGINAL",
      },
    });
    expect(onUpdate).not.toHaveBeenCalled();

    onBroadcast?.({
      payload: { ceremonyId: CEREMONY_ID, kind: "ORIGINAL" },
    });
    expect(onUpdate).toHaveBeenCalledTimes(1);

    stop();
    expect(removeChannel).toHaveBeenCalledWith(channel);
  });

  it("ignores malformed ceremony identifiers", () => {
    const client = { channel: vi.fn(), removeChannel: vi.fn() };
    vi.mocked(createBrowserSupabaseClient).mockReturnValue(client as never);

    const stop = subscribeSignatureDocumentUpdate("../invalid", vi.fn());

    expect(client.channel).not.toHaveBeenCalled();
    stop();
  });
});

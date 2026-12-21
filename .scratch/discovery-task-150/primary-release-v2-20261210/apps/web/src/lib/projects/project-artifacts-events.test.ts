import { expect, it, vi } from "vitest";
import { createProjectArtifactEvents } from "./project-artifacts-events";

it("invalidates only matching projects and releases focus/event listeners", () => {
  const target = new EventTarget();
  const events = createProjectArtifactEvents(target);
  const matching = vi.fn();
  const other = vi.fn();
  const unsubscribe = events.subscribe("41", matching);
  events.subscribe("42", other);
  events.publish("41");
  expect(matching).toHaveBeenCalledTimes(1);
  expect(other).not.toHaveBeenCalled();
  target.dispatchEvent(new Event("focus"));
  expect(matching).toHaveBeenCalledTimes(2);
  unsubscribe();
  events.publish("41");
  expect(matching).toHaveBeenCalledTimes(2);
});

it("broadcasts only a versioned project ID; ignores malformed remote messages", () => {
  const mailbox: { receive: ((event: MessageEvent) => void) | null } = {
    receive: null,
  };
  const postMessage = vi.fn();
  const close = vi.fn();
  const channel = () => ({
    postMessage,
    close,
    set onmessage(value: ((event: MessageEvent) => void) | null) {
      mailbox.receive = value;
    },
  });
  const events = createProjectArtifactEvents(new EventTarget(), channel);
  const reload = vi.fn();
  const unsubscribe = events.subscribe("41", reload);
  events.publish("41");
  expect(postMessage).toHaveBeenCalledWith({ version: 1, projectId: "41" });
  mailbox.receive?.(
    new MessageEvent("message", { data: { version: 1, projectId: "41" } }),
  );
  mailbox.receive?.(
    new MessageEvent("message", { data: { version: 1, projectId: "42" } }),
  );
  mailbox.receive?.(
    new MessageEvent("message", { data: { version: 2, projectId: "41" } }),
  );
  expect(reload).toHaveBeenCalledTimes(2);
  unsubscribe();
  expect(close).toHaveBeenCalled();
});

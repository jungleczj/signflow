// Invalidation is only a hint to refetch authorized server projections. No
// artifact, customer data or authority travels in a browser event/channel.
type Channel = {
  postMessage(value: unknown): void;
  close(): void;
  onmessage: ((event: MessageEvent) => void) | null;
};
const eventName = "signflow:project-artifacts-changed";
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value);
export function createProjectArtifactEvents(
  target: EventTarget,
  channel?: () => Channel,
) {
  return {
    publish(projectId: string) {
      if (!validId(projectId)) return;
      const payload = { version: 1, projectId };
      target.dispatchEvent(new CustomEvent(eventName, { detail: payload }));
      try {
        const sender = channel?.();
        sender?.postMessage(payload);
        sender?.close();
      } catch {
        /* Focus refresh remains available. */
      }
    },
    subscribe(projectId: string | null, reload: () => void) {
      const receive = (data: unknown) => {
        if (!data || typeof data !== "object") return;
        const payload = data as Record<string, unknown>;
        if (
          payload.version === 1 &&
          validId(payload.projectId) &&
          (!projectId || payload.projectId === projectId)
        )
          reload();
      };
      const local = (event: Event) => receive((event as CustomEvent).detail);
      let receiver: Channel | undefined;
      try {
        receiver = channel?.();
        if (receiver) receiver.onmessage = (event) => receive(event.data);
      } catch {
        /* Some browsers disable channels. */
      }
      target.addEventListener(eventName, local);
      target.addEventListener("focus", reload);
      return () => {
        target.removeEventListener(eventName, local);
        target.removeEventListener("focus", reload);
        receiver?.close();
      };
    },
  };
}
function browserEvents() {
  return createProjectArtifactEvents(
    window,
    typeof BroadcastChannel === "undefined"
      ? undefined
      : () => new BroadcastChannel("signflow-project-artifacts-v1"),
  );
}
export function publishProjectArtifactChange(projectId: string) {
  if (typeof window !== "undefined") browserEvents().publish(projectId);
}
export function subscribeProjectArtifactChanges(
  projectId: string | null,
  reload: () => void,
) {
  return typeof window !== "undefined"
    ? browserEvents().subscribe(projectId, reload)
    : () => {};
}

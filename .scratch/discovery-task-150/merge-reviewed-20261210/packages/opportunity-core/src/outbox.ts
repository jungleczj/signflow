export type SignalObserved = Readonly<{
  organizationId: string;
  signalId: string;
  traceId: string;
}>;

export function createSignalObserved(input: SignalObserved): SignalObserved {
  const keys = Object.keys(input).sort();
  if (
    keys.join(",") !== "organizationId,signalId,traceId" ||
    Object.values(input).some((value) => value.trim().length === 0)
  ) {
    throw new Error("SIGNAL_OBSERVED_INVALID");
  }
  return Object.freeze({ ...input });
}

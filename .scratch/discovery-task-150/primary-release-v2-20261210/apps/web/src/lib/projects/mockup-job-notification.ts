"use client";

import { createBrowserSupabaseClient } from "../supabase/browser";

type TerminalStatus = "SUCCEEDED" | "FAILED" | "MANUAL_REVIEW";

function isMatchingTerminal(
  jobId: string,
  value: unknown,
): value is { jobId: string; status: TerminalStatus } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  return (
    payload.jobId === jobId &&
    (payload.status === "SUCCEEDED" ||
      payload.status === "FAILED" ||
      payload.status === "MANUAL_REVIEW")
  );
}

/** A notification is only a hint; callers must read the authorized job API. */
export function subscribeMockupJobTerminal(
  jobId: string,
  onWake: () => void,
  onConnectionChange: (connected: boolean) => void,
): () => void {
  if (!/^[1-9]\d{0,18}$/.test(jobId)) throw new Error("MOCKUP_JOB_ID_INVALID");
  const client = createBrowserSupabaseClient();
  const channel = client
    .channel(`mockup-job:${jobId}`, { config: { private: true } })
    .on("broadcast", { event: "terminal" }, ({ payload }) => {
      if (isMatchingTerminal(jobId, payload)) onWake();
    })
    .subscribe((status) => {
      const connected = status === "SUBSCRIBED";
      onConnectionChange(connected);
      if (connected) onWake();
    });
  return () => {
    void client.removeChannel(channel);
  };
}

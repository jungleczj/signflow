"use client";

import { createBrowserSupabaseClient } from "../supabase/browser";
import { publishProjectArtifactChange } from "./project-artifacts-events";

const PROJECT_ID_PATTERN = /^[1-9][0-9]{0,18}$/;

function isMatchingProject(payload: unknown, projectId: string): boolean {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as { projectId?: unknown };
  return value.projectId === projectId;
}

/**
 * Subscribe to authoritative project milestone updates published by the
 * database. This is only a wake-up hint: callers must refetch through the
 * authorized server projection.
 */
export function subscribeProjectRealtimeChange(
  projectId: string,
  onWake: () => void,
): () => void {
  if (!PROJECT_ID_PATTERN.test(projectId)) return () => undefined;

  const client = createBrowserSupabaseClient();
  const wake = () => {
    // Reuse the existing data-free browser channel so an open project list or
    // mockup workspace also refetches after a background completion.
    publishProjectArtifactChange(projectId);
    onWake();
  };
  const channel = client
    .channel(`project-artifacts:${projectId}`, { config: { private: true } })
    .on("broadcast", { event: "project-updated" }, ({ payload }) => {
      if (isMatchingProject(payload, projectId)) wake();
    })
    .subscribe((status) => {
      // Refetch once after (re)connecting to close the gap between the initial
      // server render and an event that arrived before the socket was ready.
      if (status === "SUBSCRIBED") wake();
    });

  return () => {
    void client.removeChannel(channel);
  };
}

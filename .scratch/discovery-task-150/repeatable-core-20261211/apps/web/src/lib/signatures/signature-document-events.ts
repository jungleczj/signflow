"use client";

import { createBrowserSupabaseClient } from "../supabase/browser";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isDocumentEvent(payload: unknown, ceremonyId: string): boolean {
  if (!payload || typeof payload !== "object") return false;
  const value = payload as { ceremonyId?: unknown; kind?: unknown };
  return (
    value.ceremonyId === ceremonyId &&
    (value.kind === "ORIGINAL" || value.kind === "SIGNED")
  );
}

/**
 * Subscribe to PDF replacement events for one ceremony. This is only a wake-up
 * hint: the client always re-reads the PDF through the authorized endpoint.
 */
export function subscribeSignatureDocumentUpdate(
  ceremonyId: string,
  onUpdate: () => void,
): () => void {
  if (!UUID_PATTERN.test(ceremonyId)) return () => undefined;

  const client = createBrowserSupabaseClient();
  const channel = client
    .channel(`signature-document:${ceremonyId}`)
    .on("broadcast", { event: "document-updated" }, ({ payload }) => {
      if (isDocumentEvent(payload, ceremonyId)) onUpdate();
    })
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

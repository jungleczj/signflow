"use client";

import { createBrowserClient } from "@supabase/ssr";

import { readSupabasePublicConfig } from "./config";

export function createBrowserSupabaseClient() {
  const { url, publishableKey } = readSupabasePublicConfig();
  return createBrowserClient(url, publishableKey, {
    db: { schema: "api" },
  });
}

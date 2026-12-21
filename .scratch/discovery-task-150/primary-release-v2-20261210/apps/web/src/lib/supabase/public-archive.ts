import { createClient } from "@supabase/supabase-js";

import { readSupabasePublicConfig } from "./config";

/**
 * Anonymous Supabase client for the no-login public research archive.
 * Uses the publishable key only; no cookies, no service-role secret, no tenant
 * context. The RPC it calls is an explicit anonymous read surface.
 */
export function createPublicArchiveClient() {
  const { url, publishableKey } = readSupabasePublicConfig();
  return createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema: "api" },
  });
}

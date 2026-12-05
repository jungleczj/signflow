import "server-only";

import { createClient } from "@supabase/supabase-js";
import { readSupabaseServerSecretConfig } from "./server-secret-config";

/**
 * Service-role client scoped to the `app` schema for webhook-side writes.
 * Never import this into a Client Component: it bypasses RLS and is only for
 * server-verified Paddle events.
 */
export function createAppAdminSupabaseClient() {
  const { url, secretKey } = readSupabaseServerSecretConfig();
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema: "app" },
  });
}

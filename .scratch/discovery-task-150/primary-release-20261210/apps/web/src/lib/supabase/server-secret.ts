import "server-only";

import { createClient } from "@supabase/supabase-js";
import { readSupabaseServerSecretConfig } from "./server-secret-config";

export function createServerSecretSupabaseClient() {
  const { url, secretKey } = readSupabaseServerSecretConfig();
  return createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema: "api" },
  });
}

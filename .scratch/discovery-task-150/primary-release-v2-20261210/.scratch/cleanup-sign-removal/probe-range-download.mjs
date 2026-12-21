import fs from "node:fs";
import { createRequire } from "node:module";

import { downloadProjectAssetByRanges } from "../../apps/web/src/lib/projects/project-asset-read.ts";

const require = createRequire(
  new URL("../../apps/web/package.json", import.meta.url),
);
const { createClient } = require("@supabase/supabase-js");
const environment = {};
for (const line of fs
  .readFileSync(new URL("../../apps/web/.env.local", import.meta.url), "utf8")
  .split(/\r?\n/)) {
  const separator = line.indexOf("=");
  if (separator < 1 || line.trimStart().startsWith("#")) continue;
  let value = line.slice(separator + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  )
    value = value.slice(1, -1);
  environment[line.slice(0, separator).trim()] = value;
}
const url = environment.SUPABASE_URL ?? environment.NEXT_PUBLIC_SUPABASE_URL;
const key =
  environment.SUPABASE_SECRET_KEY ?? environment.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("SERVER_CONFIG_MISSING");
const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const hash = "e5c654c4067fd85bfe52d756c956753a864dd6d1e74c57ab491cd75fd053735c";
const { data, error } = await client.storage
  .from("project-assets")
  .createSignedUrl(`25/project-assets/${hash}`, 600);
if (error || !data?.signedUrl) throw new Error("SIGN_FAILED");
try {
  const startedAt = Date.now();
  const result = await downloadProjectAssetByRanges({
    signedUrl: data.signedUrl,
    expectedOrigin: url,
    expectedHash: hash,
    maxBytes: 20 * 1024 * 1024,
  });
  console.log(
    JSON.stringify({ ok: true, bytes: result.size, ms: Date.now() - startedAt }),
  );
} catch (failure) {
  console.log(
    JSON.stringify({
      ok: false,
      code: failure instanceof Error ? failure.message : "UNKNOWN_FAILURE",
    }),
  );
  process.exitCode = 1;
}

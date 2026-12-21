import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";
test("scoped pending evaluation is a separate forward migration composed from schema 64", async () => {
  assert.equal(
    await readFile(
      "supabase/migrations/20261011160000_cleanup_user_evaluation.sql",
      "utf8",
    ),
    await composeSchemaMigration(process.cwd(), [
      "64_cleanup_user_evaluation.sql",
      "65_cleanup_evaluation_claim.sql",
    ]),
  );
});
test("expired scoped leases can be recovered after quota exhaustion without a new paid claim", async () => {
  const scope = await readFile(
    "supabase/schemas/64_cleanup_user_evaluation.sql",
    "utf8",
  );
  const claim = await readFile(
    "supabase/schemas/65_cleanup_evaluation_claim.sql",
    "utf8",
  );
  assert.match(scope, /p_recovery boolean default false/);
  assert.match(scope, /if p_recovery then return true; end if;/);
  assert.match(
    scope,
    /p_started_at,job\.status = 'RUNNING' and job\.lease_expires_at <= now\(\)/,
  );
  assert.match(
    claim,
    /p_started_at,v_job\.status = 'RUNNING' and v_job\.lease_expires_at <= now\(\)/,
  );
  assert.ok(
    claim.indexOf("CLEANUP_LEASE_EXPIRED_AMBIGUOUS") <
      claim.indexOf("started_at = now(),profile_snapshot"),
  );
});

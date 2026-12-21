import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "116_mockup_queued_recovery.sql";
const migrationFile = "20261126120000_mockup_queued_recovery.sql";

test("only a fully stored queued mockup can be claimed or recovered", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  const claim = sql.match(
    /create or replace function private\.claim_mockup_generation\([\s\S]*?\n\$\$;/,
  )?.[0];
  const dispatch = sql.match(
    /create function api\.list_ready_mockup_generation\([\s\S]*?\n\$\$;/,
  )?.[0];
  assert.ok(claim);
  assert.ok(dispatch);
  assert.match(claim, /if v_job\.ready_at is null then return null/);
  assert.ok(
    claim.indexOf("if v_job.ready_at is null") <
      claim.indexOf("set status = 'RUNNING'"),
  );
  assert.match(
    dispatch,
    /job\.status = 'QUEUED' and job\.ready_at is not null/,
  );
  assert.match(
    dispatch,
    /stale\.ready_at is null and stale\.created_at < now\(\) - interval '2 minutes'/,
  );
  assert.match(
    dispatch,
    /stale\.ready_at is not null and stale\.ready_at < now\(\) - interval '30 minutes'/,
  );
  assert.doesNotMatch(dispatch, /where job\.status = 'RUNNING'/);
});

test("read/start queue expiry preserves a bounded recovery window", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  for (const name of ["start_mockup_generation", "read_mockup_generation"]) {
    const body = sql.match(
      new RegExp(
        `create or replace function private\\.${name}\\([\\s\\S]*?\\n\\$\\$;`,
      ),
    )?.[0];
    assert.ok(body);
    assert.match(body, /ready_at is null/);
    assert.match(body, /ready_at is not null/);
  }
  assert.match(
    sql,
    /grant execute on function api\.mark_mockup_generation_ready[\s\S]*?to service_role/,
  );
  assert.match(
    sql,
    /grant execute on function api\.list_ready_mockup_generation[\s\S]*?to service_role/,
  );
});

test("recovery migration is an exact generated forward migration", async () => {
  const [migration, generated] = await Promise.all([
    readFile(`supabase/migrations/${migrationFile}`, "utf8"),
    composeSchemaMigration(process.cwd(), [schemaFile]),
  ]);
  assert.equal(migration, generated);
  assert.doesNotMatch(
    migration,
    /\b(?:drop|truncate)\s+(?:table|schema|database)\b/i,
  );
});

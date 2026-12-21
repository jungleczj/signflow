import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "123_sign_code_candidate_atomic_completion.sql";
const migrationFile =
  "20261127130000_sign_code_candidate_atomic_completion.sql";

test("candidate completion migration is generated from its schema source", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [schemaFile]);
  const actual = await readFile(`supabase/migrations/${migrationFile}`, "utf8");
  assert.equal(actual, expected);
});

test("candidate is bound to its claimed check and remains private", async () => {
  const sql = await readFile(`supabase/schemas/${schemaFile}`, "utf8");
  assert.match(sql, /api\.complete_sign_code_discovery_job\(/);
  assert.match(sql, /v_job\.organization_id and project_id=v_job\.project_id/);
  assert.match(sql, /candidate_payload=p_candidate_payload/);
  assert.match(
    sql,
    /p_candidate_payload->>'sourceSha256' is distinct from p_source_sha256/,
  );
  assert.match(
    sql,
    /p_candidate_payload->>'jurisdictionKey' is distinct from v_job\.jurisdiction_key/,
  );
  assert.match(sql, /to service_role;/);
  assert.doesNotMatch(
    sql,
    /\b(?:insert into|update|delete from)\s+app\.sign_code_reference_snapshots\b/i,
  );
});

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaPath =
  "supabase/schemas/92_mockup_generation_composition_readback.sql";
const migrationPath =
  "supabase/migrations/20261103100000_mockup_generation_composition_readback.sql";

test("saved generation readback returns only the frozen photo composition inputs", async () => {
  const sql = await readFile(schemaPath, "utf8");
  assert.match(sql, /private\.has_active_membership\(organization_id\)/i);
  assert.match(sql, /private\.mockup_generation_source_is_current\(/i);
  assert.match(sql, /'spec',\s*v_job\.manifest->'spec'/i);
  assert.match(sql, /'placement',\s*v_job\.manifest->'placement'/i);
  assert.match(sql, /'nightView',\s*v_job\.manifest->'nightView'/i);
  assert.match(sql, /'artworkVersionId',\s*v_job\.artwork_version_id::text/i);
  assert.doesNotMatch(sql, /day_prompt|night_prompt|api_key|secret/i);
  assert.match(
    sql,
    /grant execute on function private\.read_mockup_generation\(bigint,bigint,bigint,bigint\)\s+to authenticated/i,
  );
});

test("forward migration exactly matches the declarative schema source", async () => {
  const [migration, generated] = await Promise.all([
    readFile(migrationPath, "utf8"),
    composeSchemaMigration(process.cwd(), [
      "92_mockup_generation_composition_readback.sql",
    ]),
  ]);
  assert.equal(migration, generated);
});

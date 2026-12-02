import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const schema = await readFile(
  new URL(
    "../../supabase/schemas/124_municipal_source_registry.sql",
    import.meta.url,
  ),
  "utf8",
);
const migration = await readFile(
  new URL(
    "../../supabase/migrations/20261129210000_municipal_source_registry.sql",
    import.meta.url,
  ),
  "utf8",
);

test("registry tables carry officiality and accessibility, not three fields", () => {
  assert.match(schema, /create table app\.sign_code_municipal_jurisdictions/);
  assert.match(schema, /create table app\.sign_code_municipal_sources/);
  for (const column of [
    "is_official",
    "officiality_basis",
    "is_accessible",
    "last_http_status",
    "verification_verdict",
  ]) {
    assert.match(schema, new RegExp(column));
  }
  assert.doesNotMatch(schema, /fields_payload|fields_extraction_status/);
});

test("three fields remain in the original archive snapshot table", async () => {
  const archive = await readFile(
    new URL(
      "../../supabase/schemas/108_sign_code_reference_archive.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(archive, /create table app\.sign_code_reference_snapshots/);
  assert.match(archive, /payload jsonb not null/);
  assert.match(archive, /api\.read_sign_code_reference/);
});

test("migration is mechanically sourced from the schema", () => {
  assert.ok(migration.startsWith("-- source: supabase/schemas/124_municipal_source_registry.sql\n"));
  assert.equal(
    migration.replace(/^-- source: .*\n/, ""),
    schema,
  );
});

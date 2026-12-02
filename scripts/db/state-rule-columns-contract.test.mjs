import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaFile = "135_sign_code_state_rule_columns.sql";
const migrationFile = "20261130030000_sign_code_state_rule_columns.sql";
const schema = fs.readFileSync(
  new URL(`../../supabase/schemas/${schemaFile}`, import.meta.url),
  "utf8",
);
const migration = fs.readFileSync(
  new URL(`../../supabase/migrations/${migrationFile}`, import.meta.url),
  "utf8",
);

test("forward migration is mechanically identical to schema source", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [schemaFile]);
  assert.equal(migration, expected);
});

test("schema defines rule-tier and official link reachability columns", () => {
  for (const column of [
    "rule_scope text not null default 'MUNICIPAL'",
    "primary_source_url text",
    "primary_source_accessible boolean",
    "primary_source_http_status integer",
    "primary_source_checked_at timestamptz",
  ]) {
    assert.ok(schema.includes(column), `missing column: ${column}`);
  }
});

test("schema enforces state-source completeness", () => {
  assert.match(schema, /sign_code_snapshot_rule_scope_check check/);
  assert.match(schema, /sign_code_snapshot_state_source_check check/);
  assert.match(schema, /rule_scope in \('STATE', 'MUNICIPAL'\)/);
});

test("RPC returns the new tier and link columns", () => {
  for (const field of [
    "'ruleScope', v_snapshot.rule_scope",
    "'primarySourceUrl', v_snapshot.primary_source_url",
    "'primarySourceAccessible', v_snapshot.primary_source_accessible",
    "'primarySourceHttpStatus', v_snapshot.primary_source_http_status",
    "'primarySourceCheckedAt', v_snapshot.primary_source_checked_at",
  ]) {
    assert.ok(schema.includes(field), `schema missing RPC field: ${field}`);
    assert.ok(migration.includes(field), `migration missing RPC field: ${field}`);
  }
});

test("official reference rows render derived three fields without a review placeholder", () => {
  const script = fs.readFileSync(
    new URL("../sign-codes/build-state-snapshot-import.mjs", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(script, /value: "Local review required"/);
  assert.match(script, /OFFICIAL_REFERENCE/);
  assert.match(script, /catalogGuidanceFromSource/);
});

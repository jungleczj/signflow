import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "121_sign_code_city_key_normalization.sql";
const migration = "20261127110000_sign_code_city_key_normalization.sql";

function enqueueDefinition(sql) {
  const start = sql.indexOf("create function api.enqueue_sign_code_discovery_job(");
  const replacementStart = sql.indexOf(
    "create or replace function api.enqueue_sign_code_discovery_job(",
  );
  const first = start >= 0 ? start : replacementStart;
  assert.notEqual(first, -1);
  const end = sql.indexOf("\n$$;", first);
  assert.notEqual(end, -1);
  return sql.slice(first, end + 4);
}

test("city-key correction migration is mechanically generated", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [source]);
  const actual = await readFile(`supabase/migrations/${migration}`, "utf8");
  assert.equal(actual, expected);
});

test("city-key correction changes only normalization, preserving authorization and idempotency", async () => {
  const legacy = enqueueDefinition(
    await readFile("supabase/schemas/118_sign_code_discovery_queue.sql", "utf8"),
  ).replace(/^create function/, "create or replace function");
  const next = enqueueDefinition(
    await readFile(`supabase/schemas/${source}`, "utf8"),
  );
  const oldStart = legacy.indexOf("and upper(regexp_replace(btrim(location.city)");
  const nextStart = next.indexOf("and pg_catalog.btrim(");
  const oldEnd = legacy.indexOf(" =\n        case when p_jurisdiction_key", oldStart);
  const nextEnd = next.indexOf(" = case when p_jurisdiction_key", nextStart);
  assert.ok(oldStart > 0 && nextStart > 0 && oldEnd > oldStart && nextEnd > nextStart);
  assert.equal(
    next.slice(0, nextStart) + legacy.slice(oldStart, oldEnd) +
      next.slice(nextEnd).replace(" = case when", " =\n        case when"),
    legacy,
  );
  assert.match(next, /pg_catalog\.normalize\(location\.city, NFKD\)/);
  assert.match(next, /U&'\[\\0300-\\036F\]'/);
  assert.match(next, /pg_catalog\.upper\(/);
  assert.match(next, /collate "C"/);
  assert.match(next, /'\[\^A-Z\]\+', '_', 'g'/);
});

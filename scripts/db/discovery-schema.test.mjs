import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";

const tables = [
  "regions",
  "source_catalog",
  "region_source_routes",
  "field_mappings",
  "records",
  "leads",
  "contact_candidates",
  "contact_evidence",
  "contact_searches",
];
test("public intelligence archive is private, explicitly denied to API roles and RLS protected", async () => {
  const sql = await readFile(
    "supabase/schemas/149_discovery_source_contacts.sql",
    "utf8",
  );
  for (const table of tables) {
    assert.match(
      sql,
      new RegExp(`create table private.discovery_${table} \\(`),
    );
    assert.match(
      sql,
      new RegExp(
        `alter table private.discovery_${table} force row level security`,
      ),
    );
  }
  assert.match(
    sql,
    /revoke all on table[\s\S]*from public, anon, authenticated/,
  );
  assert.doesNotMatch(sql, /grant[\s\S]*to authenticated/);
});
test("evidence is immutable and buyer authority cannot be inferred from a score", async () => {
  const sql = await readFile(
    "supabase/schemas/149_discovery_source_contacts.sql",
    "utf8",
  );
  assert.match(sql, /before update or delete on private.discovery_records/);
  assert.match(sql, /unique \(source_id, source_record_id, raw_hash\)/);
  assert.match(sql, /buyer_authority text not null default 'UNKNOWN'/);
  assert.match(sql, /supplier_selection text not null default 'UNKNOWN'/);
  assert.match(sql, /reachability text not null default 'UNKNOWN'/);
  assert.match(
    sql,
    /identity_status <> 'VERIFIED' or identity_record_id is not null/,
  );
  assert.match(
    sql,
    /authority_status <> 'CONFIRMED' or authority_record_id is not null/,
  );
});

import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";

test("storefront field enrichment is additive, sourced and does not expose private tables", async () => {
  const sql = await readFile(
    "supabase/schemas/156_discovery_storefront_fields.sql",
    "utf8",
  );
  assert.match(sql, /alter table private\.discovery_leads/);
  for (const field of [
    "permit_number",
    "scope_description",
    "latitude",
    "longitude",
    "website_record_id",
    "opening_record_id",
    "address_record_id",
  ])
    assert.match(sql, new RegExp(`add column ${field} `));
  assert.match(sql, /opening_text is null or opening_record_id is not null/);
  assert.match(sql, /website_url is null or \(website_record_id is not null/);
  assert.doesNotMatch(
    sql,
    /grant\s+select[\s\S]*?to\s+(?:anon|authenticated)/i,
  );
  assert.match(sql, /private\.read_discovery_archive\(p_organization_id/);
  assert.match(
    sql,
    /create or replace function api\.read_public_discovery_snapshot\(/,
  );
  assert.match(sql, /private\.has_active_membership\(p_organization_id\)/);
  assert.match(sql, /'facts'/);
});

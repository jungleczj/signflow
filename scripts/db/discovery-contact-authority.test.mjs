import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";

test("authoritative contact rule retains multi-source gates and exact official tenant evidence", async () => {
  const sql = await readFile(
    "supabase/schemas/157_discovery_contact_authority.sql",
    "utf8",
  );
  for (const phrase of [
    "contact-multisource-v2",
    "c.identity_channels >= 2 and c.contact_channels >= 2",
    "c.first_party_contact or c.authoritative_government_contact",
    "c.identity_record_id",
    "contact:tdlr-tenant",
    "TABS",
    "TENANT",
    "having count(*) = 1",
    "organization_suppression_status = 'CLEAR'",
  ])
    assert.ok(sql.includes(phrase), `Missing rule: ${phrase}`);
  assert.ok(sql.includes("'hasAuthoritativeGovernmentContact'"));
  assert.ok(sql.includes("private.has_active_membership(p_organization_id)"));
});

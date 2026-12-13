import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "192_mockup_visual_review_direct_use_reenable.sql";
const migration = "20261213140000_mockup_visual_review_direct_use_reenable.sql";
const targets = [
  ["private.mockup_ai_review_profile(bigint,uuid)", "v_model"],
  ["private.complete_mockup_ai_review(bigint,uuid,jsonb,jsonb,jsonb,text)", "v_model"],
  ["private.claim_existing_mockup_ai_review(bigint)", "v_model"],
  ["api.prepare_mockup_generation_attempt(bigint,uuid,text)", "v_review_model"],
  [
    "api.complete_mockup_generation_attempt(bigint,uuid,integer,jsonb,jsonb,jsonb,bigint,text)",
    "v_model",
  ],
];

test("direct-use re-enable migration is exactly generated from schema", async () => {
  assert.equal(
    await readFile(`supabase/migrations/${migration}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [source]),
  );
});

test("all reviewer model reads keep the product-owner evaluated_at waiver", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  for (const [signature, modelAlias] of targets) {
    assert.ok(sql.includes(`('${signature}', '${modelAlias}')`), `missing ${signature}`);
  }
  assert.match(sql, /regexp_matches\(v_definition, v_pattern, 'gi'\)/);
  assert.match(
    sql,
    /v_matches = 1 then[\s\S]*execute regexp_replace\(v_definition, v_pattern, v_replacement, 'i'\)/,
  );
  assert.match(
    sql,
    /PRODUCT_OWNER_DIRECT_USE_2026_11_28/,
  );
  assert.match(sql, /evaluated_at is null and .*approval_basis/);
});

test("reviewer route is re-approved without claiming a fixed evaluation ran", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(
    sql,
    /set status = 'APPROVED',\s+evaluated_at = null/,
  );
  assert.match(sql, /prompt_template like '%all seven checks%'/);
  assert.match(
    sql,
    /where route_key = 'image\.mockup\.visual_review'/,
  );
  assert.match(
    sql,
    /request_limits->>'approval_basis' = 'PRODUCT_OWNER_DIRECT_USE_2026_11_28'/,
  );
  assert.doesNotMatch(sql, /evaluated_at\s*=\s*now\(\)/i);
});

test("migration stays idempotent and forward-only", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(sql, /elsif position\('PRODUCT_OWNER_DIRECT_USE_2026_11_28'/);
  assert.match(sql, /if v_updated = 0 then/);
  assert.match(sql, /MOCKUP_REVIEW_DIRECT_USE_REGISTRY_MISMATCH/);
  assert.doesNotMatch(sql, /\b(drop|truncate)\b/i);
  assert.doesNotMatch(sql, /delete\s+from/i);
  assert.doesNotMatch(sql, /alter\s+table/i);
  assert.doesNotMatch(sql, /insert\s+into\s+private\.ai_model_registry/i);
});

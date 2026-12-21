import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const file = "107_mockup_image_quota_fallback.sql";
const read = (name) => readFile(`supabase/schemas/${name}`, "utf8");
const claim = (sql) =>
  sql.slice(
    sql.indexOf("create or replace function private.claim_mockup_generation("),
  );

test("image fallbacks are distinct registry candidates without invented approval or cost", async () => {
  const sql = await read(file);
  for (const model of [
    "gemini-3.1-flash-image",
    "gemini-3.1-flash-lite-image",
    "gemini-3-pro-image",
  ]) {
    assert.ok(sql.includes(`'${model}'`));
  }
  assert.match(sql, /'SIGN_MOCKUP', 'PENDING_EVALUATION', null, null/);
  assert.match(sql, /on conflict \(route_key\) do nothing/);
  assert.match(sql, /fallback_max_unit_cost_micros[\s\S]*?220000/);
  assert.doesNotMatch(
    sql.slice(
      0,
      sql.indexOf(
        "create or replace function private.claim_mockup_generation(",
      ),
    ),
    /set\s+(?:model_id|status|evaluated_at)\s*=/i,
  );
});

test("only evaluated task-compatible budgeted models enter the ordered flat snapshot", async () => {
  const sql = await read(file);
  for (const fragment of [
    "v_registry.provider = 'GOOGLE'",
    "v_registry.purpose = 'SIGN_MOCKUP'",
    "v_registry.status = 'APPROVED'",
    "v_registry.evaluated_at is not null",
    "v_registry.evaluated_at <= now()",
    "v_registry.unit_cost_micros <= v_budget",
    "v_registry.unit_cost_micros is not null",
    "jsonb_array_length(v_routes) > 3",
    "v_registry.model_id = any(v_seen)",
    "jsonb_array_elements_text(v_routes)",
    "revoke all on function private.mockup_image_fallback_snapshot",
    "from public, anon, authenticated",
    "MOCKUP_WORKER_DENIED",
  ])
    assert.ok(sql.includes(fragment), `Missing ${fragment}`);
  assert.match(sql, /generativelanguage\.googleapis\.com\/v1beta\/models\//);
});

test("claim retains every prior lease, tenant, source and card guard", async () => {
  const before = claim(await read("106_mockup_card_generation.sql"));
  const priorClaim = before.slice(
    0,
    before.indexOf(
      "\ncreate or replace function private.complete_mockup_generation(",
    ),
  );
  const after = claim(await read(file));
  assert.equal(
    after.trim(),
    priorClaim
      .replace(
        "'unitCostMicros',v_registry.unit_cost_micros)",
        "'unitCostMicros',v_registry.unit_cost_micros) || private.mockup_image_fallback_snapshot(v_registry)",
      )
      .trim(),
  );
});

test("fallback migration is mechanically composed from its schema source", async () => {
  const migrations = (await readdir("supabase/migrations")).filter((name) =>
    name.endsWith("_mockup_image_quota_fallback.sql"),
  );
  assert.equal(migrations.length, 1);
  assert.equal(
    await readFile(`supabase/migrations/${migrations[0]}`, "utf8"),
    await composeSchemaMigration(process.cwd(), [file]),
  );
});

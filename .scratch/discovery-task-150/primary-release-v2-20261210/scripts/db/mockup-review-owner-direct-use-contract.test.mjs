import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const schema = readFileSync(
  "supabase/schemas/126_mockup_visual_review_owner_direct_use.sql",
  "utf8",
);
const migration = readFileSync(
  "supabase/migrations/20261128110000_mockup_visual_review_owner_direct_use.sql",
  "utf8",
);

test("owner direct use is a forward-only, exact-route reviewer exception", () => {
  assert.equal(migration, schema);
  assert.match(schema, /route_key = 'image\.mockup\.visual_review'/);
  assert.match(schema, /model_id = 'gemini-3\.8-flash'/);
  assert.match(schema, /status = 'APPROVED'/);
  assert.match(schema, /evaluated_at = null/);
  assert.match(schema, /PRODUCT_OWNER_DIRECT_USE_2026_11_28/);
  assert.match(schema, /v_matches <> 1/);
  assert.doesNotMatch(schema, /evaluated_at\s*=\s*(?:now\(\)|current_timestamp)/i);
  assert.doesNotMatch(schema, /\b(?:drop|truncate|delete)\b/i);
});

test("every latest reviewer gate has one bounded null-evaluation predicate", () => {
  const functions = [
    ["113_mockup_ai_visual_review.sql", "private.mockup_ai_review_profile", "v_model"],
    ["113_mockup_ai_visual_review.sql", "private.complete_mockup_ai_review", "v_model"],
    ["119_mockup_photo_scene_ai_review.sql", "private.claim_existing_mockup_ai_review", "v_model"],
    ["124_mockup_reviewed_attempts.sql", "api.prepare_mockup_generation_attempt", "v_review_model"],
    ["124_mockup_reviewed_attempts.sql", "api.complete_mockup_generation_attempt", "v_model"],
  ];
  for (const [file, name, alias] of functions) {
    const sql = readFileSync(`supabase/schemas/${file}`, "utf8");
    const start = sql.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `${name} exists`);
    const body = sql.slice(start, sql.indexOf("$$;", start) + 3);
    const pattern = new RegExp(
      `or\\s+${alias}\\.evaluated_at\\s+is\\s+null\\s+or\\s+${alias}\\.evaluated_at\\s*>\\s*now\\(\\)`,
      "gi",
    );
    assert.equal([...body.matchAll(pattern)].length, 1, `${name} baseline`);
    assert.match(body, /image\.mockup\.visual_review/);
  }
});

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const source = "133_mockup_rendered_elements_readback.sql";

test("saved element readback uses published layers before initial composition", async () => {
  const sql = await readFile(`supabase/schemas/${source}`, "utf8");
  assert.match(sql, /a154d9e95963728ba2e882bc83806014/);
  assert.match(sql, /'renderedArtworkVersionIds'/);
  assert.match(sql, /'renderedTextLineIds'/);
  assert.match(sql, /when jsonb_typeof\(v_job\.day_result->'cardLayers'\) = 'array' then/);
  assert.match(sql, /when jsonb_typeof\(v_job\.manifest#>'\{spec,composition\}'\) = 'object' then/);
  assert.match(sql, /when v_job\.status <> 'SUCCEEDED' then null/g);
  assert.match(sql, /MOCKUP_RENDERED_READ_BASELINE_MISMATCH/);
  assert.doesNotMatch(sql, /\b(?:drop|truncate|delete)\b/i);
});

test("rendered element readback migration is mechanically generated", async () => {
  const actual = await readFile(
    "supabase/migrations/20261129020000_mockup_rendered_elements_readback.sql",
    "utf8",
  );
  assert.equal(actual, await composeSchemaMigration(process.cwd(), [source]));
});

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaPath = new URL(
  "../../supabase/schemas/78_cleanup_texture_continuity_prompt.sql",
  import.meta.url,
);
const migrationPath = new URL(
  "../../supabase/migrations/20261026094500_cleanup_texture_continuity_prompt.sql",
  import.meta.url,
);

test("Cleanup Registry prompts reconstruct any sign environment with invisible seams", async () => {
  const schema = await readFile(schemaPath, "utf8");

  assert.match(schema, /route_key = 'image\.cleanup\.generate'/);
  assert.match(schema, /route_key = 'image\.cleanup\.refine'/);
  assert.match(schema, /complete all three cleanup goals in this single pass/i);
  assert.match(schema, /remove every remaining sign part and shadow/i);
  assert.match(schema, /repair the actual supporting surface or background/i);
  assert.match(schema, /repair the edge seam so the boundary is invisible/i);
  assert.match(schema, /brick or stone masonry, stucco, concrete/i);
  assert.match(
    schema,
    /wood, metal panels or cladding, glass and reflections/i,
  );
  assert.match(schema, /a vehicle body, a pole or post, a fence, pavement/i);
  assert.match(schema, /an interior, sky, foliage/i);
  assert.match(schema, /patterns, reflections, transparency, grain, pores/i);
  assert.match(schema, /match local scale, orientation, irregularity, color/i);
  assert.match(
    schema,
    /no smooth rectangle, blurred patch, repeated clone pattern/i,
  );
  assert.match(schema, /halo, seam, tonal step, or shadow ghost/i);
  assert.match(schema, /black pixels must remain unchanged/i);
});

test("the forward migration is mechanically identical to schema 78", async () => {
  const [schema, migration] = await Promise.all([
    readFile(schemaPath, "utf8"),
    readFile(migrationPath, "utf8"),
  ]);

  assert.equal(
    migration,
    `-- source: supabase/schemas/78_cleanup_texture_continuity_prompt.sql\n${schema}`,
  );
});

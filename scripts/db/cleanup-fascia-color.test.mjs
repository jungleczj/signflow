import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schema = "181_cleanup_fascia_color.sql";
const sql = await readFile("supabase/schemas/" + schema, "utf8");
const baseline = await readFile("supabase/schemas/80_cleanup_illuminated_sign_prompt.sql", "utf8");
const deployed = await readFile("supabase/schemas/79_cleanup_direct_image_model.sql", "utf8");

test("Cleanup narrows removal to sign parts and preserves the same substrate in both prompts", () => {
  const parts = Object.fromEntries(Array.from(
    sql.matchAll(/v_(\w+) constant text := '([^']+)'/g), match => [match[1], match[2]],
  ));
  for (const source of [baseline, deployed]) {
    const originals = [...source.matchAll(/v_(generate|refine) constant text := '([^']+)'/g)];
    assert.equal(originals.length, 2);
    for (const [, , original] of originals)
      assert.ok(sql.includes(createHash("md5").update(original).digest("hex")));
  }
  assert.deepEqual(Object.keys(parts), ["generate", "refine"]);
  for (const [route, prompt] of Object.entries(parts)) {
    assert.match(prompt, /Automatically inpaint only those holes/);
    assert.doesNotMatch(prompt, /Reconstruct the scene as if/);
    assert.match(prompt, /advertising panel/i);
    assert.match(prompt, /fascia or recessed wall panel/i);
    assert.match(prompt, /unaffected gaps between and beside letters/);
    assert.match(prompt, /Never blend in colors from letters, logos/);
    assert.match(prompt, /Keep exposed substrate unchanged/);
    assert.match(prompt, /sign-caused illumination/i);
    assert.equal(prompt.includes("{{correctionGoal}}"), route === "refine");
    assert.ok(prompt.length < 10000);
  }
  assert.match(sql, /CLEANUP_FASCIA_BASELINE_MISMATCH/);
  assert.match(sql, /then 'PENDING_EVALUATION'/);
  assert.doesNotMatch(sql, /then 'APPROVED'/);
});

test("Cleanup forward migration is mechanically generated", async () => {
  assert.equal(await readFile("supabase/migrations/20261212094000_cleanup_fascia_color.sql", "utf8"),
    await composeSchemaMigration(process.cwd(), [schema]));
});

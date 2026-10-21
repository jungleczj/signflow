import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const schemaUrls = [
  "../../supabase/schemas/49_project_sign_placement_commands.sql",
  "../../supabase/schemas/50_project_sign_placement_runtime_fix.sql",
].map((path) => new URL(path, import.meta.url));

async function schema() {
  return (await Promise.all(schemaUrls.map((url) => readFile(url, "utf8").catch(() => "")))).join("\n");
}

test("adding a map Sign persists the Sign and placement atomically", async () => {
  const sql = await schema();
  assert.match(sql, /create function api\.add_project_sign_with_placement/i);
  assert.match(sql, /insert into signage\.signs/i);
  assert.match(sql, /insert into signage\.sign_map_pins/i);
  assert.match(sql, /command_scope = 'ADD_PROJECT_SIGN_WITH_PLACEMENT'/i);
  assert.match(sql, /map\.organization_id = v_organization_id[\s\S]*?map\.project_id = p_project_id/i);
});

test("moving a Sign upserts one tenant-scoped placement without deleting other Signs", async () => {
  const sql = await schema();
  assert.match(sql, /create function api\.upsert_project_sign_placement/i);
  assert.match(
    sql,
    /on conflict on constraint sign_map_pins_sign_map_unique[\s\S]*?do update/i,
    "PL/pgSQL output variables named sign_id/map_id must not make the conflict target ambiguous at runtime",
  );
  assert.match(sql, /command_scope = 'UPSERT_PROJECT_SIGN_PLACEMENT'/i);
  assert.match(sql, /action[\s\S]*?'SIGN_PLACEMENT_UPDATED'/i);
  assert.doesNotMatch(sql, /delete\s+from\s+signage\.(?:signs|sign_map_pins)/i);
});

test("only authenticated callers can execute placement commands", async () => {
  const sql = await schema();
  for (const name of ["add_project_sign_with_placement", "upsert_project_sign_placement"]) {
    assert.match(sql, new RegExp(`revoke all on function api\\.${name}[\\s\\S]*?from public, anon, service_role`, "i"));
    assert.match(sql, new RegExp(`grant execute on function api\\.${name}[\\s\\S]*?to authenticated`, "i"));
  }
});

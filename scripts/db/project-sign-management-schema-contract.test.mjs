import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { composeSchemaMigration } from "./generate-schema-migration.mjs";

const schemaPath = new URL(
  "../../supabase/schemas/51_project_sign_management_commands.sql",
  import.meta.url,
);

test("Sign management adds the observed fourth shape", async () => {
  const sql = await readFile(schemaPath, "utf8");
  assert.match(sql, /pin_shape in \('MONUMENT', 'WALL', 'PYLON', 'DIAMOND'\)/i);
  assert.match(sql, /create function api\.add_diamond_project_sign/i);
});

test("Sign update and delete commands are tenant scoped, versioned, idempotent and audited", async () => {
  const sql = await readFile(schemaPath, "utf8");
  for (const [name, scope, action] of [
    ["update_project_sign", "UPDATE_PROJECT_SIGN", "SIGN_UPDATED"],
    ["delete_project_sign", "DELETE_PROJECT_SIGN", "SIGN_DELETED"],
  ]) {
    assert.match(sql, new RegExp(`create function api\\.${name}`, "i"));
    assert.match(sql, new RegExp(`command_scope = '${scope}'`, "i"));
    assert.match(sql, new RegExp(`'${action}'`, "i"));
    assert.match(sql, new RegExp(`revoke all on function api\\.${name}[\\s\\S]*?from public, anon, service_role`, "i"));
    assert.match(sql, new RegExp(`grant execute on function api\\.${name}[\\s\\S]*?to authenticated`, "i"));
  }
  assert.match(sql, /project\.organization_id = v_organization_id/i);
  assert.match(sql, /sign\.organization_id = v_organization_id/i);
  assert.match(sql, /v_current_version <> p_expected_version/i);
});

test("Sign management migration is the exact reviewed schema composition", async () => {
  const expected = await composeSchemaMigration(process.cwd(), [
    "51_project_sign_management_commands.sql",
  ]);
  const actual = await readFile(
    join(
      process.cwd(),
      "supabase/migrations/20261001171000_project_sign_management_commands.sql",
    ),
    "utf8",
  );
  assert.equal(actual, expected);
});

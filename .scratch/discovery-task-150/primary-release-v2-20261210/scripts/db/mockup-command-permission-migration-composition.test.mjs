import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { composeSchemaMigration } from "./generate-schema-migration.mjs";

test("Mockup command permission repair migration matches its reviewed schema source", async () => {
  const composed = await composeSchemaMigration(process.cwd(), ["52_mockup_command_execution_grant.sql"]);
  const migration = await readFile(new URL(
    "../../supabase/migrations/20261003083000_mockup_command_execution_grant.sql", import.meta.url,
  ), "utf8");
  assert.equal(migration, composed);
});

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

const deployed = join(
  process.cwd(),
  "supabase/migrations/20260919111000_project_workflow_actions.sql",
);
const forwardPatch = join(
  process.cwd(),
  "supabase/migrations/20261201050000_execute_agreement_workflow.sql",
);

test("Project workflow deployed migration stays unchanged and forward-only", async () => {
  const sql = await readFile(deployed, "utf8");

  assert.match(
    sql,
    /p_action not in \('SAVE_SURVEY', 'SELECT_CONCEPT', 'PUBLISH_PROPOSAL', 'RELEASE_HANDOFF'\)/,
    "已部署 migration 的原始 action 白名单不得被修改",
  );
  assert.doesNotMatch(
    sql,
    /EXECUTE_AGREEMENT/,
    "已部署 migration 不得被追改为包含新 action",
  );
});

test("EXECUTE_AGREEMENT reaches the deployed function through a replace patch", async () => {
  const sql = await readFile(forwardPatch, "utf8");

  assert.match(
    sql,
    /create or replace function private\.authenticated_advance_project_workflow\(/,
  );
  assert.match(sql, /'EXECUTE_AGREEMENT'/);
  assert.match(sql, /v_target_milestone := 'agreement_executed';/);
});

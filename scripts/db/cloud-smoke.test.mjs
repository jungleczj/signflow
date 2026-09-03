import assert from "node:assert/strict";
import test from "node:test";

async function loadSubject() {
  try {
    return await import("./cloud-smoke.mjs");
  } catch (error) {
    assert.fail(`cloud smoke runner is not implemented: ${error.message}`);
  }
}

test("runs only approved SQL contracts against the fixed production project", async () => {
  const { runCloudSmoke } = await loadSubject();
  const calls = [];
  const execute = async (command, args) => {
    calls.push({ command, args });
    return { exitCode: 0, stdout: "ok", stderr: "" };
  };

  await runCloudSmoke({
    projectRef: "cqgahycxekkmjgowwldo",
    execute,
  });

  assert.deepEqual(calls, [
    {
      command: "supabase",
      args: [
        "db",
        "query",
        "--project-ref",
        "cqgahycxekkmjgowwldo",
        "--file",
        "supabase/tests/identity.contract.sql",
      ],
    },
    {
      command: "supabase",
      args: [
        "db",
        "query",
        "--project-ref",
        "cqgahycxekkmjgowwldo",
        "--file",
        "supabase/tests/opportunity_invariants.contract.sql",
      ],
    },
    {
      command: "supabase",
      args: [
        "db",
        "query",
        "--project-ref",
        "cqgahycxekkmjgowwldo",
        "--file",
        "supabase/tests/ingestion_idempotency.contract.sql",
      ],
    },
    {
      command: "supabase",
      args: [
        "db",
        "query",
        "--project-ref",
        "cqgahycxekkmjgowwldo",
        "--file",
        "supabase/tests/review_audit.contract.sql",
      ],
    },
  ]);
});

test("rejects a mismatched project before executing SQL", async () => {
  const { runCloudSmoke } = await loadSubject();
  let executions = 0;

  await assert.rejects(
    runCloudSmoke({
      projectRef: "wrong-project",
      execute: async () => {
        executions += 1;
        return { exitCode: 0, stdout: "", stderr: "" };
      },
    }),
    /PROJECT_REF_MISMATCH/,
  );
  assert.equal(executions, 0);
});

test("fails the deployment gate when a SQL contract exits non-zero", async () => {
  const { runCloudSmoke } = await loadSubject();

  await assert.rejects(
    runCloudSmoke({
      projectRef: "cqgahycxekkmjgowwldo",
      execute: async () => ({
        exitCode: 1,
        stdout: "",
        stderr: "contract failed",
      }),
    }),
    /CLOUD_SMOKE_FAILED:identity\.contract\.sql/,
  );
});

test("fails the deployment gate when pgTAP reports a failed assertion with exit zero", async () => {
  const { runCloudSmoke } = await loadSubject();

  await assert.rejects(
    runCloudSmoke({
      projectRef: "cqgahycxekkmjgowwldo",
      execute: async () => ({
        exitCode: 0,
        stdout:
          " result | not ok 2 - tenant boundary\nLooks like you failed 1 test of 2",
        stderr: "",
      }),
    }),
    /CLOUD_SMOKE_FAILED:identity\.contract\.sql/,
  );
});

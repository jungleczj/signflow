import { spawn } from "node:child_process";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

import { assertProjectRef } from "./assert-project-ref.mjs";

const approvedContracts = [
  "supabase/tests/identity.contract.sql",
  "supabase/tests/opportunity_invariants.contract.sql",
  "supabase/tests/ingestion_idempotency.contract.sql",
  "supabase/tests/review_audit.contract.sql",
];

export async function executeCommand(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (exitCode) => {
      resolve({ exitCode: exitCode ?? 1, stdout, stderr });
    });
  });
}

export async function runCloudSmoke({ projectRef, execute = executeCommand }) {
  const verifiedProjectRef = assertProjectRef(projectRef);
  const results = [];

  for (const contract of approvedContracts) {
    const result = await execute("supabase", [
      "db",
      "query",
      "--project-ref",
      verifiedProjectRef,
      "--file",
      contract,
    ]);
    if (result.exitCode !== 0 || hasTapFailure(result.stdout)) {
      throw new Error(`CLOUD_SMOKE_FAILED:${basename(contract)}`, {
        cause: new Error(result.stderr || result.stdout),
      });
    }
    results.push({ contract, stdout: result.stdout });
  }

  return results;
}

function hasTapFailure(stdout) {
  return (
    /\bnot ok(?:\s+\d+)?\b/i.test(stdout) ||
    /Looks like you failed\b/i.test(stdout)
  );
}

function isMainModule() {
  return (
    Boolean(process.argv[1]) &&
    import.meta.url === pathToFileURL(process.argv[1]).href
  );
}

if (isMainModule()) {
  if (!process.env.SUPABASE_ACCESS_TOKEN) {
    throw new Error("SUPABASE_ACCESS_TOKEN_REQUIRED");
  }
  const results = await runCloudSmoke({
    projectRef: process.env.SUPABASE_PROJECT_REF,
  });
  for (const result of results) {
    process.stdout.write(result.stdout);
  }
  console.log(
    `Cloud smoke passed: ${results.length}/${approvedContracts.length}`,
  );
}

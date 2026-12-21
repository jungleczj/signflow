import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
const run = (...args) =>
  spawnSync(process.execPath, ["scripts/cleanup/run-worker.mjs", ...args], {
    encoding: "utf8",
    env: {
      ...process.env,
      CLEANUP_WORKER_ENABLED: "0",
      SUPABASE_URL: "",
      SUPABASE_SECRET_KEY: "",
      GEMINI_API_KEY: "",
      BFL_API_KEY: "",
    },
  });
test("worker does not process jobs without explicit --run", () => {
  const result = run();
  assert.equal(result.status, 0);
  assert.match(result.stdout, /worker is not running/);
});
test("check loads the real worker with no credentials, queue or paid calls", () => {
  const result = run("--check");
  assert.equal(result.status, 0);
  assert.match(
    result.stdout,
    /no credentials, network, queue or paid calls executed/,
  );
});
test("run fails closed before connecting when worker authorization is absent", () => {
  const result = run("--run", "--once");
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^CLEANUP_WORKER_DISABLED\s*$/);
});
test("evaluation worker requires an explicit complete identity scope before connecting", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/cleanup/run-worker.mjs", "--run", "--evaluation", "--once"],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        CLEANUP_WORKER_ENABLED: "1",
        CLEANUP_EVALUATION_ENABLED: "1",
        CLEANUP_EVALUATION_ACTOR_USER_ID: "",
        CLEANUP_EVALUATION_ORGANIZATION_ID: "",
      },
    },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /^CLEANUP_EVALUATION_CONFIG_REQUIRED\s*$/);
});

const queueRun = (
  scenario,
  args = ["--check-queue", "--evaluation"],
  extra = {},
) =>
  spawnSync(
    process.execPath,
    [
      "--import",
      "./scripts/cleanup/fixtures/queue-fetch.mjs",
      "scripts/cleanup/run-worker.mjs",
      ...args,
    ],
    {
      encoding: "utf8",
      timeout: 15000,
      env: {
        ...process.env,
        CLEANUP_WORKER_ENABLED: "0",
        CLEANUP_EVALUATION_ENABLED: "1",
        CLEANUP_EVALUATION_NO_EXPIRY: "1",
        CLEANUP_EVALUATION_ACTOR_USER_ID:
          "00000000-0000-4000-8000-000000000001",
        CLEANUP_EVALUATION_ORGANIZATION_ID: "1",
        CLEANUP_EVALUATION_STARTS_AT: new Date(Date.now() - 1000).toISOString(),
        CLEANUP_EVALUATION_EXPIRES_AT: "",
        SUPABASE_URL: "https://cqgahycxekkmjgowwldo.supabase.co",
        SUPABASE_SECRET_KEY: "local-fixture-key",
        GEMINI_API_KEY: "",
        BFL_API_KEY: "",
        CLEANUP_FIXTURE_SCENARIO: scenario,
        ...extra,
      },
    },
  );
const jsonLines = (output) =>
  output
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
const jsonEvents = (output) =>
  output
    .trim()
    .split("\n")
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
const assertPrivate = (result) => {
  assert.doesNotMatch(
    result.stdout + result.stderr,
    /PRIVATE_FIXTURE|local-fixture-key/,
  );
};
test("queue check reads one scoped batch with executor disabled and never claims returned jobs", () => {
  const result = queueRun("success");
  assert.equal(result.status, 0, result.stderr);
  const events = jsonLines(result.stdout);
  assert.equal(events[0].status, "QUEUE_CHECK_OK");
  assert.equal(events[0].pendingCount, 1);
  assert.equal(events[0].httpStatus, 200);
  assert.equal(events[0].mode, "USER_EVALUATION");
  assert.match(events[0].traceId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(events[1], { fixtureRequests: 1 });
  assert.doesNotMatch(result.stdout, /WORKER_STARTED|WORKER_READY|"42"/);
  assertPrivate(result);
});
test("queue check requires the explicit evaluation argument before any request", () => {
  const result = queueRun("success", ["--check-queue"]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CLEANUP_EVALUATION_ARGUMENT_REQUIRED/);
  assert.deepEqual(jsonLines(result.stdout), [{ fixtureRequests: 0 }]);
});
test("queue check rejects incomplete evaluation identity before any request", () => {
  const result = queueRun("success", undefined, {
    CLEANUP_EVALUATION_ACTOR_USER_ID: "",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CLEANUP_EVALUATION_CONFIG_REQUIRED/);
  assert.deepEqual(jsonLines(result.stdout), [{ fixtureRequests: 0 }]);
});
test("queue check retains HTTP status and safe database code without database text", () => {
  const result = queueRun("http");
  assert.equal(result.status, 1);
  const [event] = jsonLines(result.stderr);
  assert.equal(event.code, "CLEANUP_QUEUE_FAILED");
  assert.equal(event.httpStatus, 403);
  assert.equal(event.databaseCode, "42501");
  assertPrivate(result);
});
test("queue check captures allowlisted transport cause before SDK discards it", () => {
  const result = queueRun("transport");
  assert.equal(result.status, 1);
  const [event] = jsonLines(result.stderr);
  assert.equal(event.code, "CLEANUP_QUEUE_FAILED");
  assert.equal(event.httpStatus, 0);
  assert.equal(event.transportCode, "ENOTFOUND");
  assertPrivate(result);
});
test("queue check never logs unknown transport codes or exception messages", () => {
  const result = queueRun("unknown-transport");
  assert.equal(result.status, 1);
  const [event] = jsonLines(result.stderr);
  assert.equal(event.code, "CLEANUP_QUEUE_FAILED");
  assert.equal(event.transportCode, null);
  assertPrivate(result);
});
test("queue check preserves invalid queue domain error", () => {
  const result = queueRun("invalid");
  assert.equal(result.status, 1);
  const [event] = jsonLines(result.stderr);
  assert.equal(event.code, "CLEANUP_QUEUE_INVALID");
  assert.equal(event.httpStatus, 200);
  assertPrivate(result);
});
test("queue check combined with run cannot enable or claim jobs", () => {
  const result = queueRun("success", [
    "--check-queue",
    "--run",
    "--evaluation",
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(jsonLines(result.stdout)[0].status, "QUEUE_CHECK_OK");
  assert.doesNotMatch(result.stdout, /WORKER_STARTED|WORKER_READY/);
});
test("worker never reports readiness before validating the first queue response", () => {
  const result = queueRun("invalid", ["--run", "--evaluation", "--once"], {
    CLEANUP_WORKER_ENABLED: "1",
  });
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout, /WORKER_READY/);
  assert.equal(jsonLines(result.stderr)[0].code, "CLEANUP_QUEUE_INVALID");
});
test("worker reports readiness after a valid first discovery response", () => {
  const result = queueRun("empty", ["--run", "--evaluation", "--once"], {
    CLEANUP_WORKER_ENABLED: "1",
  });
  assert.equal(result.status, 0, result.stderr);
  const events = jsonLines(result.stdout);
  assert.equal(events[0].status, "WORKER_STARTED");
  assert.equal(events[1].status, "WORKER_READY");
  assert.equal(events[1].httpStatus, 200);
  assert.equal(events[1].traceId, events[0].traceId);
  assert.deepEqual(events[2], { fixtureRequests: 1 });
});
test("queue check never reads the global queue when evaluation is disabled", () => {
  const result = queueRun("success", ["--check-queue"], {
    CLEANUP_EVALUATION_ENABLED: "0",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /CLEANUP_EVALUATION_ARGUMENT_REQUIRED/);
  assert.deepEqual(jsonLines(result.stdout), [{ fixtureRequests: 0 }]);
});
test("SDK queue discovery times out with a safe code instead of hanging", async () => {
  const { createCleanupQueueDiagnostics } = await import(
    "./queue-diagnostics.mjs"
  );
  const diagnostics = createCleanupQueueDiagnostics(
    async (_input, init) =>
      new Promise((_resolve, reject) => {
        const watchdog = setTimeout(
          () => reject(new Error("unbounded fixture")),
          500,
        );
        init.signal?.addEventListener(
          "abort",
          () => {
            clearTimeout(watchdog);
            reject(init.signal.reason);
          },
          { once: true },
        );
      }),
    20,
  );
  const require = createRequire(
    new URL("../../apps/web/package.json", import.meta.url),
  );
  const { createClient } = require("@supabase/supabase-js");
  const client = createClient(
    "https://localhost.invalid",
    "local-fixture-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: diagnostics.fetch },
    },
  );
  const started = performance.now();
  const result = await client.rpc("pending_cleanup_evaluation_jobs", {});
  assert.equal(result.status, 0);
  assert.equal(diagnostics.snapshot().transportCode, "ETIMEDOUT");
  assert.ok(performance.now() - started < 400, "discovery exceeded its bound");
});
test("discovery timeout keeps the caller abort signal effective", async () => {
  const { createCleanupQueueDiagnostics } = await import(
    "./queue-diagnostics.mjs"
  );
  const controller = new AbortController();
  const diagnostics = createCleanupQueueDiagnostics(
    async (_input, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener(
          "abort",
          () => reject(init.signal.reason),
          { once: true },
        );
      }),
  );
  const promise = diagnostics.fetch(
    "https://localhost.invalid/rest/v1/rpc/pending_cleanup_jobs",
    {
      signal: controller.signal,
    },
  );
  controller.abort(new Error("caller abort"));
  await assert.rejects(promise, /caller abort/);
});
test("queue timeout does not replace signals for storage or claim requests", async () => {
  const { createCleanupQueueDiagnostics } = await import(
    "./queue-diagnostics.mjs"
  );
  const controller = new AbortController();
  const diagnostics = createCleanupQueueDiagnostics(async (_input, init) => {
    assert.equal(init.signal, controller.signal);
    return new Response("ok");
  });
  for (const pathname of [
    "/storage/v1/object/project-assets/fixture",
    "/rest/v1/rpc/claim_cleanup_job",
  ]) {
    const response = await diagnostics.fetch(
      `https://localhost.invalid${pathname}`,
      { signal: controller.signal },
    );
    assert.equal(await response.text(), "ok");
  }
});
test("completion diagnostics report only status and allowlisted transport code", async () => {
  const { createCleanupQueueDiagnostics } = await import(
    "./queue-diagnostics.mjs"
  );
  const diagnostics = createCleanupQueueDiagnostics(
    async () => new Response("PRIVATE_FIXTURE_MESSAGE", { status: 400 }),
  );
  await diagnostics.fetch(
    "https://localhost.invalid/rest/v1/rpc/complete_cleanup_job",
    { method: "POST" },
  );
  assert.deepEqual(diagnostics.completionSnapshot(), {
    httpStatus: 400,
    transportCode: null,
  });
  const network = createCleanupQueueDiagnostics(async () => {
    throw Object.assign(new Error("PRIVATE_FIXTURE_MESSAGE"), {
      cause: { code: "ETIMEDOUT" },
    });
  });
  await assert.rejects(
    network.fetch(
      "https://localhost.invalid/rest/v1/rpc/complete_cleanup_job",
      { method: "POST" },
    ),
  );
  assert.deepEqual(network.completionSnapshot(), {
    httpStatus: 0,
    transportCode: "ETIMEDOUT",
  });
});

const completionFixture = `
const calls = [];
const asset = {
  contentHash: "a".repeat(64),
  storageObjectName: "1/project-assets/" + "a".repeat(64),
  mimeType: "image/png",
  widthPixels: 1,
  heightPixels: 1,
};
const claim = {
  jobId: "17", sessionId: "7", organizationId: "1", projectId: "2",
  signId: "3", photoVersionId: "4", operation: "DETECT",
  sessionRevision: 1, source: asset,
  baseline: { ...asset, photoVersionId: "4" },
  removeMask: [], keepMask: [], inheritedRemoveMask: [], inheritedKeepMask: [],
  correctionGoal: null, leaseToken: "00000000-0000-4000-8000-000000000017",
  actorUserId: process.env.CLEANUP_EVALUATION_ACTOR_USER_ID,
  createdAt: new Date().toISOString(),
  profile: {
    routeKey: "image.cleanup.detect", provider: "FIXTURE", modelId: "fixture",
    purpose: "SIGN_COMPONENT_DETECTION", status: "APPROVED",
    evaluatedAt: "2026-10-10T00:00:00.000Z", unitCostMicros: 0,
    promptTemplate: "fixture", requestLimits: {}, outputSchema: {},
  },
};
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  const body = init.body ? JSON.parse(init.body) : null;
  calls.push({ path: url.pathname, body });
  const json = (value, status = 200) => new Response(JSON.stringify(value), {
    status, headers: { "Content-Type": "application/json" },
  });
  if (url.pathname === "/rest/v1/rpc/pending_cleanup_evaluation_jobs")
    return json(["17"]);
  if (url.pathname === "/rest/v1/rpc/claim_cleanup_job")
    return json(claim);
  if (url.pathname.startsWith("/storage/v1/object/"))
    return json({ message: "PRIVATE_FIXTURE_STORAGE" }, 404);
  if (url.pathname === "/rest/v1/rpc/complete_cleanup_job") {
    const attempts = calls.filter((call) => call.path === url.pathname).length;
    if ((process.env.CLEANUP_COMPLETION_SCENARIO === "reset-once" && attempts === 1) ||
        process.env.CLEANUP_COMPLETION_SCENARIO === "reset-always")
      throw Object.assign(new TypeError("PRIVATE_FIXTURE_COMPLETION"), {
        cause: { code: "ECONNRESET" },
      });
    if (process.env.CLEANUP_COMPLETION_SCENARIO === "http")
      return json({ code: "42501", message: "PRIVATE_FIXTURE_COMPLETION" }, 403);
    return json({ jobId: "17", status: "FAILED", cleanupVersionId: null,
      replayed: attempts > 1 });
  }
  throw new Error("fixture forbids unexpected network requests");
};
process.on("exit", () => console.log(JSON.stringify({ fixtureCalls: calls })));
`;
const completionRun = (scenario) =>
  spawnSync(
    process.execPath,
    [
      "--import",
      `data:text/javascript,${encodeURIComponent(completionFixture)}`,
      "scripts/cleanup/run-worker.mjs",
      "--run",
      "--evaluation",
      "--once",
    ],
    {
      encoding: "utf8",
      timeout: 15000,
      env: {
        ...process.env,
        CLEANUP_WORKER_ENABLED: "1",
        CLEANUP_EVALUATION_ENABLED: "1",
        CLEANUP_EVALUATION_NO_EXPIRY: "1",
        CLEANUP_EVALUATION_ACTOR_USER_ID:
          "00000000-0000-4000-8000-000000000001",
        CLEANUP_EVALUATION_ORGANIZATION_ID: "1",
        CLEANUP_EVALUATION_STARTS_AT: new Date(Date.now() - 1000).toISOString(),
        CLEANUP_EVALUATION_EXPIRES_AT: "",
        SUPABASE_URL: "https://cqgahycxekkmjgowwldo.supabase.co",
        SUPABASE_SECRET_KEY: "local-fixture-key",
        GEMINI_API_KEY: "",
        BFL_API_KEY: "",
        CLEANUP_COMPLETION_SCENARIO: scenario,
      },
    },
  );
const fixtureCompletions = (runResult) => {
  const calls = jsonEvents(runResult.stdout).at(-1).fixtureCalls;
  return {
    calls,
    completions: calls.filter(
      (call) => call.path === "/rest/v1/rpc/complete_cleanup_job",
    ),
  };
};
test("worker retries the same failed result after a lost completion response", () => {
  const result = completionRun("reset-once");
  assert.equal(result.status, 0, result.stderr);
  const { calls, completions } = fixtureCompletions(result);
  assert.equal(
    calls.filter((call) => call.path.includes("claim_cleanup")).length,
    1,
  );
  assert.equal(
    calls.filter((call) => call.path.startsWith("/storage/")).length,
    1,
  );
  assert.equal(completions.length, 2);
  assert.deepEqual(completions[1].body, completions[0].body);
  assert.equal(completions[0].body.p_job_id, "17");
  assert.equal(
    completions[0].body.p_lease_token,
    "00000000-0000-4000-8000-000000000017",
  );
  assert.deepEqual(completions[0].body.p_result, {
    status: "FAILED",
    errorCode: "CLEANUP_ASSET_LOAD_FAILED",
  });
  assert.deepEqual(
    jsonEvents(result.stdout)
      .filter((event) => event.jobId === "17")
      .at(-1),
    { jobId: "17", status: "FAILED" },
  );
  assertPrivate(result);
});
test("worker does not retry a rejected completion response", () => {
  const result = completionRun("http");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fixtureCompletions(result).completions.length, 1);
  const failure = jsonEvents(result.stderr).find(
    (event) => event.status === "WORKER_COMPLETION_FAILED",
  );
  assert.equal(failure?.httpStatus, 403);
  assertPrivate(result);
});
test("worker stops retrying completion after three transport failures", () => {
  const result = completionRun("reset-always");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fixtureCompletions(result).completions.length, 3);
  const failure = jsonEvents(result.stderr).find(
    (event) => event.status === "WORKER_COMPLETION_FAILED",
  );
  assert.equal(failure?.transportCode, "ECONNRESET");
  assertPrivate(result);
});

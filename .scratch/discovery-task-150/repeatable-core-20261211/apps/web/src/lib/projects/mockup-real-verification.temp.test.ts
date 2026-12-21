import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: vi.fn() }));

import { createMockupGenerationWorkerDependencies } from "./mockup-generation-server";
import { executeMockupGenerationJob } from "./mockup-generation-worker";

const jobId = process.env.RUN_SIGNFLOW_REAL_JOB_ID;
const traceId = process.env.RUN_SIGNFLOW_REAL_TRACE_ID;
const maxRounds = Number(process.env.RUN_SIGNFLOW_REAL_MAX_ROUNDS ?? "3");

describe.skipIf(!jobId || !traceId)("one authorized 3D sign generation", () => {
  it(
    "runs only this frozen job through bounded generation and AI review",
    async () => {
      if (!jobId || !traceId || !/^[1-9]\d*$/.test(jobId) ||
        !/^[0-9a-f-]{36}$/.test(traceId) ||
        !Number.isInteger(maxRounds) || maxRounds < 1 || maxRounds > 3) {
        throw new Error("REAL_JOB_SCOPE_INVALID");
      }
      const dependencies = createMockupGenerationWorkerDependencies();
      if (process.env.NODE_USE_ENV_PROXY !== "1" || !process.env.HTTPS_PROXY) {
        throw new Error("REAL_JOB_PROXY_NOT_CONFIGURED");
      }
      const providerCheck = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models",
        { headers: { "x-goog-api-key": dependencies.apiKey } },
      );
      if (!providerCheck.ok) throw new Error("REAL_JOB_PROVIDER_UNREACHABLE");
      let status = "SKIPPED";
      for (let round = 1; round <= maxRounds; round += 1) {
        status = await executeMockupGenerationJob(jobId, traceId, dependencies);
        console.info("authorized_real_generation_round", {
          jobId,
          round,
          status,
        });
        if (status !== "QUEUED") break;
      }
      expect(status).toBe("SUCCEEDED");
    },
    16 * 60 * 1000,
  );
});

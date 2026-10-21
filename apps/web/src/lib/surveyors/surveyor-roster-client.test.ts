import { describe, expect, it, vi } from "vitest";

import {
  addSurveyor,
  loadSurveyorRoster,
  setSurveyorStatus,
  SurveyorRosterClientError,
} from "./surveyor-roster-client";

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-trace-id": "trace-client" },
  });
}

describe("Surveyor roster browser client", () => {
  it("loads entries without caching", async () => {
    const fetcher = vi.fn(async () => response({
      surveyors: [{ id: "8", email: "field@example.com", status: "active", version: 1 }],
    }));

    await expect(loadSurveyorRoster(fetcher)).resolves.toHaveLength(1);
    expect(fetcher).toHaveBeenCalledWith("/api/organization/surveyors", {
      credentials: "same-origin",
      cache: "no-store",
    });
  });

  it("adds by email with an idempotency key", async () => {
    const fetcher = vi.fn(async () => response({
      result: { surveyorId: "8", version: 1, replayed: false },
    }, 201));

    await expect(addSurveyor("field@example.com", "key-a", fetcher)).resolves.toMatchObject({
      surveyorId: "8",
      version: 1,
    });
    expect(fetcher).toHaveBeenCalledWith("/api/organization/surveyors", expect.objectContaining({
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "key-a",
      },
      body: JSON.stringify({ email: "field@example.com" }),
    }));
  });

  it("changes status and surfaces stable failures", async () => {
    const fetcher = vi.fn(async () => response({ code: "VERSION_CONFLICT" }, 409));

    await expect(setSurveyorStatus(
      "8",
      "disabled",
      2,
      "key-b",
      fetcher,
    )).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
      status: 409,
      traceId: "trace-client",
    } satisfies Partial<SurveyorRosterClientError>);
  });
});

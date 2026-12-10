import { describe, expect, it, vi } from "vitest";

import {
  projectDetailsIntentKey,
  ProjectDetailsUpdateError,
  submitProjectDetailsUpdate,
} from "./project-details-client";

const input = {
  expectedVersion: 3,
  clientName: "Northstar Dental Group",
  site: {
    addressLine1: "1840 Riverside Drive",
    city: "Austin",
    region: "TX",
    postalCode: "78741",
    countryCode: "US" as const,
    latitude: null,
    longitude: null,
  },
  contacts: [],
  surveyorUserIds: ["058f801f-9fb7-43c8-ae7f-e9eef2902afb"],
  notes: "Updated",
};

describe("Project Details browser client", () => {
  it("creates a Project/version-scoped intent key", () => {
    expect(projectDetailsIntentKey("41", 3, () => "uuid-a")).toBe(
      "project-details:41:3:uuid-a",
    );
  });

  it("PATCHes the existing Project route", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      result: { projectId: "41", resultingVersion: 4, replayed: false },
      traceId: "trace-update",
    }), { status: 200, headers: { "content-type": "application/json" } }));

    await expect(submitProjectDetailsUpdate("41", input, "key-a", fetcher)).resolves.toEqual({
      projectId: "41",
      resultingVersion: 4,
      replayed: false,
      traceId: "trace-update",
    });
    expect(fetcher).toHaveBeenCalledWith("/api/projects/41", {
      method: "PATCH",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "key-a",
      },
      body: JSON.stringify(input),
    });
  });

  it("preserves stable code, status, and trace on failure", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({
      code: "PROJECT_VERSION_CONFLICT",
      traceId: "trace-conflict",
    }), { status: 409, headers: { "content-type": "application/json" } }));

    await expect(submitProjectDetailsUpdate("41", input, "key-b", fetcher)).rejects.toMatchObject({
      code: "PROJECT_VERSION_CONFLICT",
      status: 409,
      traceId: "trace-conflict",
    } satisfies Partial<ProjectDetailsUpdateError>);
  });
});

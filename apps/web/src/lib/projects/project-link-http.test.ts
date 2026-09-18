import { describe, expect, it, vi } from "vitest";

import {
  linkProjectOpportunity,
  projectOpportunityLinkKey,
  unlinkProjectOpportunity,
} from "./project-link-http";

describe("Project Opportunity link client", () => {
  it("uses the same endpoint with explicit POST and DELETE semantics", async () => {
    const fetcher = vi.fn(async () =>
      new Response(
        JSON.stringify({
          result: {
            projectId: "41",
            opportunityId: "9",
            resultingVersion: 4,
            replayed: false,
            audit: {
              actorUserId: "user-a",
              occurredAt: "2026-09-18T08:30:00.000Z",
              before: { opportunityId: "9", linked: false },
              after: { opportunityId: "9", linked: true },
            },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await linkProjectOpportunity("41", "9", 3, "link-01", fetcher);
    await unlinkProjectOpportunity("41", "9", 4, "unlink-01", fetcher);

    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      "/api/projects/41/opportunities",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetcher).toHaveBeenNthCalledWith(
      2,
      "/api/projects/41/opportunities",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("derives a stable action-scoped idempotency key", () => {
    expect(projectOpportunityLinkKey("LINK", "41", "9", 3)).toBe(
      projectOpportunityLinkKey("LINK", "41", "9", 3),
    );
    expect(projectOpportunityLinkKey("UNLINK", "41", "9", 4)).not.toBe(
      projectOpportunityLinkKey("LINK", "41", "9", 3),
    );
    expect(projectOpportunityLinkKey("LINK", "41", "9", 5)).not.toBe(
      projectOpportunityLinkKey("LINK", "41", "9", 3),
    );
  });

  it("surfaces the normalized server error without losing the trace id", async () => {
    const fetcher = async () =>
      new Response(
        JSON.stringify({ code: "PROJECT_LINK_CONFLICT", traceId: "trace-9" }),
        { status: 409, headers: { "content-type": "application/json" } },
      );

    await expect(
      linkProjectOpportunity("41", "9", 3, "link-01", fetcher),
    ).rejects.toMatchObject({
      code: "PROJECT_LINK_CONFLICT",
      traceId: "trace-9",
    });
  });
});

import { afterEach, expect, it, vi } from "vitest";

const publish = vi.hoisted(() => vi.fn());
vi.mock("./project-artifacts-events", () => ({
  publishProjectArtifactChange: publish,
}));

import { submitProjectWorkflowAction } from "./project-workflow-client";

afterEach(() => {
  vi.unstubAllGlobals();
  publish.mockClear();
});

it("invalidates every open project view only after a saved workflow transition", async () => {
  const result = {
    projectId: "41",
    resultingVersion: 4,
    milestone: "proposal_published",
    eventId: "9",
    replayed: false,
  };
  const fetcher = vi.fn(async () =>
    Response.json({ result }, { status: 200 }),
  );
  vi.stubGlobal("fetch", fetcher);
  vi.stubGlobal("crypto", { randomUUID: () => "intent-1" });

  await expect(
    submitProjectWorkflowAction({
      projectId: "41",
      expectedVersion: 3,
      action: "PUBLISH_PROPOSAL",
      payload: {},
    }),
  ).resolves.toEqual(result);
  expect(publish).toHaveBeenCalledExactlyOnceWith("41");
  expect(fetcher).toHaveBeenCalledWith(
    "/api/projects/41/workflow",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        expectedVersion: 3,
        action: "PUBLISH_PROPOSAL",
        payload: {},
      }),
    }),
  );
});

it("does not invalidate project views when the workflow write fails", async () => {
  vi.stubGlobal("fetch", vi.fn(async () =>
    Response.json({ code: "PROJECT_VERSION_CONFLICT" }, { status: 409 }),
  ));
  vi.stubGlobal("crypto", { randomUUID: () => "intent-2" });
  await expect(
    submitProjectWorkflowAction({
      projectId: "41",
      expectedVersion: 3,
      action: "PUBLISH_PROPOSAL",
      payload: {},
    }),
  ).rejects.toThrow("PROJECT_VERSION_CONFLICT");
  expect(publish).not.toHaveBeenCalled();
});

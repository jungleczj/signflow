import { beforeEach, expect, test, vi } from "vitest";

import { GET, PATCH } from "./route";

const mock = vi.hoisted(() => ({
  read: vi.fn(),
  save: vi.fn(),
  actor: vi.fn(),
  factory: vi.fn(),
}));

vi.mock(
  "../../../../../src/lib/projects/server-survey-checklist-dependencies",
  () => ({
    createSurveyChecklistServerDependencies: () => mock.factory(),
  }),
);

const context = { params: Promise.resolve({ projectId: "41" }) };
const item = {
  key: "facade_type",
  label: "Check facade type",
  answerType: "CHECK",
  checked: false,
  answered: false,
  version: 0,
  savedAt: null,
};

beforeEach(() => {
  mock.read.mockReset();
  mock.save.mockReset();
  mock.actor.mockReset().mockResolvedValue("verified-user");
  mock.factory.mockReset().mockImplementation(async () => ({
    port: { read: mock.read, save: mock.save },
    verifiedActorUserId: mock.actor,
    traceId: () => "route-check",
  }));
});

test("GET reaches the authenticated checklist port with no-store and trace", async () => {
  mock.read.mockResolvedValue({
    projectId: "41",
    organizationId: "7",
    templateKey: "signage.pm.default",
    templateVersion: 1,
    canEdit: true,
    items: [item],
  });

  const response = await GET(
    new Request("http://local/projects/41/survey-checklist"),
    context,
  );

  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("x-trace-id")).toBe("route-check");
  expect((await response.json()).snapshot.items).toEqual([item]);
  expect(mock.read).toHaveBeenCalledExactlyOnceWith("41");
});

test("PATCH reaches the same persisted response with actor and idempotency check", async () => {
  mock.save.mockResolvedValue({
    projectId: "41",
    item: {
      ...item,
      checked: true,
      answered: true,
      version: 1,
      savedAt: "2026-10-04T00:00:00.000Z",
    },
    replayed: false,
  });
  const request = new Request("http://local/projects/41/survey-checklist", {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      "idempotency-key": "route-key",
    },
    body: JSON.stringify({
      itemKey: "facade_type",
      checked: true,
      expectedVersion: 0,
    }),
  });

  const response = await PATCH(request, context);

  expect(response.status).toBe(200);
  expect((await response.json()).result.item.version).toBe(1);
  expect(mock.save).toHaveBeenCalledExactlyOnceWith(
    {
      projectId: "41",
      itemKey: "facade_type",
      checked: true,
      expectedVersion: 0,
      idempotencyKey: "route-key",
    },
    "route-check",
  );
});

test("missing authenticated actor cannot read a project checklist", async () => {
  mock.actor.mockResolvedValue(null);

  const response = await GET(
    new Request("http://local/projects/41/survey-checklist"),
    context,
  );

  expect(response.status).toBe(401);
  expect((await response.json()).code).toBe("AUTHENTICATION_REQUIRED");
  expect(mock.read).not.toHaveBeenCalled();
});

test("server dependency setup failure returns a traced, no-store response", async () => {
  mock.factory.mockRejectedValue(new Error("sensitive server configuration"));

  const response = await GET(new Request("http://local/projects/41/survey-checklist"), context);

  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("x-trace-id")).toBeTruthy();
  const body = await response.json();
  expect(body.code).toBe("SURVEY_CHECKLIST_SERVER_UNAVAILABLE");
  expect(body.traceId).toBe(response.headers.get("x-trace-id"));
  expect(JSON.stringify(body)).not.toContain("sensitive");
});

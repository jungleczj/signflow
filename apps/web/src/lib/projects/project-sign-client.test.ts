import { describe, expect, it, vi } from "vitest";

import {
  deleteProjectSign,
  ProjectSignRequestError,
  submitProjectSign,
  submitProjectSignDetails,
  submitProjectSignPlacement,
} from "./project-sign-client";

describe("Project Sign client", () => {
  it("submits normalized Sign data with a stable intent key", async () => {
    const fetcher = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () =>
      Response.json({
        result: {
          projectId: "41",
          signId: "91",
          resultingVersion: 2,
          replayed: false,
        },
      }, { status: 201 }),
    );
    const input = {
      projectId: "41",
      expectedVersion: 1,
      name: "  Front channel letters  ",
      color: "#c65a11",
      pinShape: "WALL" as const,
      border: true,
      pinLabel: " a ",
      placement: {
        mapId: "12",
        x: 0.375,
        y: 0.625,
      },
    };

    await submitProjectSign(input, fetcher);
    await submitProjectSign(input, fetcher);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("/api/projects/41/signs");
    expect(init).toMatchObject({ method: "POST", credentials: "same-origin" });
    expect(JSON.parse(String(init?.body))).toEqual({
      expectedVersion: 1,
      name: "Front channel letters",
      color: "#C65A11",
      pinShape: "WALL",
      border: true,
      pinLabel: "A",
      placement: {
        mapId: "12",
        x: 0.375,
        y: 0.625,
      },
    });
    expect((init?.headers as Record<string, string>)["idempotency-key"]).toMatch(
      /^project-sign:v1:[0-9a-f]{64}$/,
    );
    expect((fetcher.mock.calls[1]?.[1]?.headers as Record<string, string>)["idempotency-key"])
      .toBe((init?.headers as Record<string, string>)["idempotency-key"]);
  });

  it("persists a moved map placement with a stable coordinate-bound intent key", async () => {
    const fetcher = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () => Response.json({
      result: {
        projectId: "41",
        signId: "91",
        mapId: "12",
        resultingVersion: 3,
        replayed: false,
      },
    }));
    const input = {
      projectId: "41",
      signId: "91",
      mapId: "12",
      expectedVersion: 2,
      x: 0.25,
      y: 0.75,
    };

    await submitProjectSignPlacement(input, fetcher);
    await submitProjectSignPlacement(input, fetcher);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("/api/projects/41/signs/91/placement");
    expect(init).toMatchObject({ method: "PATCH", credentials: "same-origin" });
    expect(JSON.parse(String(init?.body))).toEqual({
      expectedVersion: 2,
      mapId: "12",
      x: 0.25,
      y: 0.75,
    });
    expect((init?.headers as Record<string, string>)["idempotency-key"]).toMatch(
      /^project-sign-placement:v1:[0-9a-f]{64}$/,
    );
    expect((fetcher.mock.calls[1]?.[1]?.headers as Record<string, string>)["idempotency-key"])
      .toBe((init?.headers as Record<string, string>)["idempotency-key"]);
  });

  it("preserves a version conflict so a move can refresh its version and retry", async () => {
    const fetcher = vi.fn(async () => Response.json({
      code: "PROJECT_SIGN_PLACEMENT_CONFLICT", traceId: "conflict-trace",
    }, { status: 409 }));
    await expect(submitProjectSignPlacement({
      projectId: "41", signId: "91", mapId: "12", expectedVersion: 2,
      x: 0.25, y: 0.75,
    }, fetcher)).rejects.toMatchObject({
      code: "PROJECT_SIGN_PLACEMENT_CONFLICT", status: 409,
    } satisfies Partial<ProjectSignRequestError>);
  });

  it("shows the sanitized database code for a placement schema failure", async () => {
    const fetcher = vi.fn(async () => Response.json({
      code: "PROJECT_SIGN_PLACEMENT_SCHEMA_OUTDATED",
      databaseCode: "42702",
      traceId: "schema-trace",
    }, { status: 503 }));
    await expect(submitProjectSignPlacement({
      projectId: "41", signId: "91", mapId: "12", expectedVersion: 2,
      x: 0.25, y: 0.75,
    }, fetcher)).rejects.toMatchObject({
      code: "PROJECT_SIGN_PLACEMENT_SCHEMA_OUTDATED",
      status: 503,
      databaseCode: "42702",
      message: "PROJECT_SIGN_PLACEMENT_SCHEMA_OUTDATED (42702). Trace schema-trace.",
    } satisfies Partial<ProjectSignRequestError>);
  });

  it("updates persisted Sign appearance through the object route", async () => {
    const fetcher = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () => Response.json({
      result: {
        projectId: "41",
        signId: "91",
        resultingVersion: 4,
        replayed: false,
      },
    }));

    await submitProjectSignDetails({
      projectId: "41",
      signId: "91",
      expectedVersion: 3,
      name: "  North entry  ",
      color: "#3b82f6",
      pinShape: "DIAMOND",
      border: false,
      pinLabel: " s2 ",
    }, fetcher);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("/api/projects/41/signs/91");
    expect(init).toMatchObject({ method: "PATCH", credentials: "same-origin" });
    expect(JSON.parse(String(init?.body))).toEqual({
      expectedVersion: 3,
      name: "North entry",
      color: "#3B82F6",
      pinShape: "DIAMOND",
      border: false,
      pinLabel: "S2",
    });
    expect((init?.headers as Record<string, string>)["idempotency-key"])
      .toMatch(/^project-sign-details:v1:[0-9a-f]{64}$/);
  });

  it("deletes a persisted Sign through a versioned idempotent request", async () => {
    const fetcher = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () => Response.json({
      result: {
        projectId: "41",
        signId: "91",
        resultingVersion: 5,
        replayed: false,
      },
    }));

    await deleteProjectSign({
      projectId: "41",
      signId: "91",
      expectedVersion: 4,
    }, fetcher);

    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("/api/projects/41/signs/91");
    expect(init).toMatchObject({ method: "DELETE", credentials: "same-origin" });
    expect(JSON.parse(String(init?.body))).toEqual({ expectedVersion: 4 });
    expect((init?.headers as Record<string, string>)["idempotency-key"])
      .toMatch(/^project-sign-delete:v1:[0-9a-f]{64}$/);
  });
});

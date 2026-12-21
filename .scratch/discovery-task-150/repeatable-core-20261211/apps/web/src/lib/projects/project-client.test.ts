import { describe, expect, it, vi } from "vitest";

import {
  createManualProjectIntentKey,
  crmImportedProjectInput,
  manualProjectInput,
  uploadProjectMapAsset,
  submitProjectCreation,
  type ProjectCapabilityInput,
} from "./project-client";

const capability: ProjectCapabilityInput = {
  client: { name: "Northstar Dental Group" },
  project: { name: "Riverside signs", notes: "" },
  site: {
    addressLine1: "1840 Riverside Drive",
    city: "Austin",
    region: "TX",
    postalCode: "78741",
    countryCode: "US",
    latitude: 30.242,
    longitude: -97.727,
  },
  contacts: [],
  maps: [
    {
      clientMapId: "satellite",
      type: "SATELLITE",
      label: "Satellite map",
      assetHash: null,
    },
  ],
  verticalPayload: { surveyorUserIds: [], signs: [] },
};

describe("Project creation client", () => {
  it("creates a fresh manual intent key from an injected UUID", () => {
    expect(createManualProjectIntentKey(() => "uuid-41")).toBe(
      "project-manual:v1:uuid-41",
    );
  });

  it("submits one manual Project intent through the shared HTTP boundary", async () => {
    const fetcher = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () =>
      Response.json(
        { projectId: "41", replayed: false, traceId: "trace-41" },
        { status: 201, headers: { "x-trace-id": "trace-41" } },
      ),
    );

    const result = await submitProjectCreation(
      manualProjectInput(capability),
      "manual-intent-01",
      fetcher,
    );

    expect(result).toEqual({
      projectId: "41",
      replayed: false,
      traceId: "trace-41",
    });
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("/api/projects");
    expect(init).toMatchObject({
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "idempotency-key": "manual-intent-01",
      },
    });
    expect(JSON.parse(String(init?.body))).toMatchObject({
      ...capability,
      origin: "MANUAL",
      originOpportunityId: null,
      externalImportRef: null,
    });
  });

  it("preserves the same Project capability for a CRM import origin", () => {
    const manual = manualProjectInput(capability);
    const imported = crmImportedProjectInput(capability, "hubspot:deal:8472");

    expect(imported).toEqual({
      ...manual,
      origin: "CRM_IMPORT",
      externalImportRef: "hubspot:deal:8472",
    });
    expect(imported.originOpportunityId).toBeNull();
  });

  it("surfaces an actionable API code and trace without fabricating success", async () => {
    const fetcher = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () =>
      Response.json(
        { code: "OPPORTUNITY_NOT_CONFIRMED", traceId: "trace-reject" },
        { status: 409, headers: { "x-trace-id": "trace-reject" } },
      ),
    );

    await expect(
      submitProjectCreation(
        manualProjectInput(capability),
        "manual-intent-02",
        fetcher,
      ),
    ).rejects.toMatchObject({
      code: "OPPORTUNITY_NOT_CONFIRMED",
      traceId: "trace-reject",
      status: 409,
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("turns a network failure into a stable project-create error", async () => {
    const fetcher = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });

    await expect(
      submitProjectCreation(
        manualProjectInput(capability),
        "manual-intent-network",
        fetcher,
      ),
    ).rejects.toMatchObject({
      code: "PROJECT_CREATE_NETWORK_ERROR",
      traceId: null,
      status: 0,
    });
  });

  it("reports a non-JSON server response instead of hiding the failure", async () => {
    const fetcher = vi.fn(async () =>
      new Response("upstream unavailable", {
        status: 502,
        headers: { "x-trace-id": "trace-non-json" },
      }),
    );

    await expect(
      submitProjectCreation(
        manualProjectInput(capability),
        "manual-intent-non-json",
        fetcher,
      ),
    ).rejects.toMatchObject({
      code: "PROJECT_CREATE_RESPONSE_INVALID",
      traceId: "trace-non-json",
      status: 502,
    });
  });

  it("reports an invalid JSON response shape instead of throwing before the error is classified", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(null, {
        status: 502,
        headers: { "x-trace-id": "trace-null-body" },
      }),
    );

    await expect(
      submitProjectCreation(
        manualProjectInput(capability),
        "manual-intent-null-body",
        fetcher,
      ),
    ).rejects.toMatchObject({
      code: "PROJECT_CREATE_RESPONSE_INVALID",
      traceId: "trace-null-body",
      status: 502,
    });
  });

  it("does not send a browser-only floor plan before private upload exists", async () => {
    const fetcher = vi.fn();
    const input = manualProjectInput({
      ...capability,
      maps: [
        ...capability.maps,
        {
          clientMapId: "floor-plan",
          type: "FLOOR_PLAN",
          label: "Lobby floor plan",
          assetHash: null,
        },
      ],
    });

    await expect(
      submitProjectCreation(input, "manual-intent-03", fetcher),
    ).rejects.toMatchObject({ code: "MAP_ASSET_UPLOAD_REQUIRED", status: 0 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("uploads a selected real map file before Project creation", async () => {
    const fetcher = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () =>
      Response.json(
        { assetHash: "a".repeat(64), replayed: false, traceId: "trace-upload" },
        { status: 201, headers: { "x-trace-id": "trace-upload" } },
      ),
    );
    const file = new File(["actual image bytes"], "floor-plan.png", {
      type: "image/png",
    });

    await expect(uploadProjectMapAsset(file, fetcher)).resolves.toEqual({
      assetHash: "a".repeat(64),
      replayed: false,
      traceId: "trace-upload",
    });
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe("/api/projects/map-assets");
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("same-origin");
    expect(init?.body).toBeInstanceOf(FormData);
    expect((init?.body as FormData).get("file")).toBe(file);
  });

  it("reports an invalid map-upload response shape with its trace", async () => {
    const fetcher = vi.fn(async () =>
      Response.json(null, {
        status: 502,
        headers: { "x-trace-id": "trace-map-null-body" },
      }),
    );
    const file = new File(["actual image bytes"], "floor-plan.png", {
      type: "image/png",
    });

    await expect(uploadProjectMapAsset(file, fetcher)).rejects.toMatchObject({
      code: "MAP_ASSET_RESPONSE_INVALID",
      traceId: "trace-map-null-body",
      status: 502,
    });
  });
});

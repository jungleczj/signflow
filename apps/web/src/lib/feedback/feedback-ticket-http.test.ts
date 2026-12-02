import { describe, expect, it, vi } from "vitest";

import {
  handleFeedbackSubmission,
  type FeedbackTicketDependencies,
} from "./feedback-ticket-http";

function createDependencies(
  overrides: Partial<FeedbackTicketDependencies> = {},
): FeedbackTicketDependencies {
  return {
    traceId: () => "trace-feedback",
    verifiedActorUserId: vi.fn(async () => "user-1"),
    actorEmail: vi.fn(async () => "owner@example.com"),
    uploadAttachment: vi.fn(async () => "CREATED" as const),
    removeAttachment: vi.fn(async () => {}),
    createTicket: vi.fn(async (input) => ({
      ticketId: input.ticketId,
      saved: true,
      createdAt: "2026-11-30T12:00:00.000Z",
    })),
    ...overrides,
  };
}

function createForm(
  overrides: Readonly<{
    type?: string;
    priority?: string;
    subject?: string;
    description?: string;
    notifyOnShip?: string;
    contactEmail?: string;
    context?: string;
    files?: readonly File[];
  }> = {},
): FormData {
  const form = new FormData();
  form.set("type", overrides.type ?? "Bug");
  form.set("priority", overrides.priority ?? "Medium");
  form.set("subject", overrides.subject ?? "Proposal card did not load");
  form.set(
    "description",
    overrides.description ?? "Sandy values stayed empty after reload.",
  );
  form.set("notifyOnShip", overrides.notifyOnShip ?? "false");
  form.set("context", overrides.context ?? JSON.stringify({ route: "/projects/12" }));
  for (const file of overrides.files ?? []) form.append("attachments", file);
  return form;
}

function submit(
  form: FormData,
  dependencies: FeedbackTicketDependencies,
  idempotencyKey = "feedback-key-123",
): Promise<Response> {
  return handleFeedbackSubmission(
    new Request("http://localhost/api/feedback", {
      method: "POST",
      headers: { "idempotency-key": idempotencyKey },
      body: form,
    }),
    dependencies,
  );
}

describe("feedback submission HTTP contract", () => {
  it("uploads attachments and creates one idempotent ticket", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "shot.png", {
      type: "image/png",
    });
    const dependencies = createDependencies();
    const response = await submit(
      createForm({
        notifyOnShip: "true",
        files: [file],
      }),
      dependencies,
    );

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body).toMatchObject({
      saved: true,
      attachmentCount: 1,
      message: "Feedback submitted.",
      traceId: "trace-feedback",
    });
    expect(body.ticketId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(dependencies.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(dependencies.createTicket).toHaveBeenCalledWith(
      expect.objectContaining({
        ticketId: body.ticketId,
        actorUserId: "user-1",
        contactEmail: "owner@example.com",
        type: "Bug",
        priority: "Medium",
        notifyOnShip: true,
        context: { route: "/projects/12" },
        idempotencyKey: "feedback-key-123",
      }),
    );
  });

  it("treats a replayed upload as an existing submission without cleanup", async () => {
    const dependencies = createDependencies({
      uploadAttachment: vi.fn(async () => "REPLAYED" as const),
      createTicket: vi.fn(async (input) => ({
        ticketId: input.ticketId,
        saved: false,
      })),
    });
    const response = await submit(createForm(), dependencies);

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ saved: false });
    expect(dependencies.removeAttachment).not.toHaveBeenCalled();
  });

  it("removes uploaded files when the database write fails", async () => {
    const dependencies = createDependencies({
      createTicket: vi.fn(async () => {
        throw new Error("FEEDBACK_SUBMISSION_FAILED");
      }),
    });
    const file = new File([new Uint8Array([1])], "detail.pdf", {
      type: "application/pdf",
    });
    const response = await submit(createForm({ files: [file] }), dependencies);

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      code: "FEEDBACK_SUBMISSION_FAILED",
    });
    expect(dependencies.removeAttachment).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid fields, too many files, and oversized totals", async () => {
    const fourFiles = Array.from(
      { length: 4 },
      (_, index) =>
        new File([new Uint8Array([index])], `shot-${index}.png`, {
          type: "image/png",
        }),
    );
    expect(
      (await submit(createForm({ files: fourFiles }), createDependencies())).status,
    ).toBe(400);
    expect(
      (await submit(createForm({ type: "Question" }), createDependencies())).status,
    ).toBe(400);
    expect(
      (await submit(createForm({ context: "not json" }), createDependencies())).status,
    ).toBe(400);

    const largeFiles = [
      new File([new Uint8Array(3 * 1024 * 1024)], "a.png", { type: "image/png" }),
      new File([new Uint8Array(3 * 1024 * 1024)], "b.png", { type: "image/png" }),
    ];
    const response = await submit(
      createForm({ files: largeFiles }),
      createDependencies(),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "FEEDBACK_TOTAL_ATTACHMENTS_TOO_LARGE",
    });
  });

  it("requires an email when ship notifications are requested", async () => {
    const dependencies = createDependencies({
      actorEmail: vi.fn(async () => null),
    });
    const response = await submit(
      createForm({ notifyOnShip: "true" }),
      dependencies,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "FEEDBACK_EMAIL_REQUIRED",
    });
    expect(dependencies.createTicket).not.toHaveBeenCalled();
  });
});

import { createHash } from "node:crypto";

import {
  FEEDBACK_LIMITS,
  attachmentExtensionFor,
  feedbackAttachmentIssue,
  normalizeFeedbackDescription,
  normalizeFeedbackSubject,
  parseFeedbackNotify,
  parseFeedbackPriority,
  parseFeedbackType,
  safeAttachmentFileName,
  sanitizeFeedbackContext,
  type FeedbackAttachmentMetadata,
  type FeedbackContext,
  type FeedbackPriority,
  type FeedbackType,
} from "./feedback-ticket-model";

export type FeedbackTicketCreateInput = Readonly<{
  ticketId: string;
  actorUserId: string | null;
  contactEmail: string | null;
  type: FeedbackType;
  priority: FeedbackPriority;
  subject: string;
  description: string;
  notifyOnShip: boolean;
  context: FeedbackContext;
  attachments: readonly FeedbackAttachmentMetadata[];
  idempotencyKey: string;
}>;

export type FeedbackTicketCreateResult = Readonly<{
  ticketId: string;
  saved: boolean;
  createdAt?: string | null;
}>;

export type FeedbackTicketDependencies = Readonly<{
  traceId?(): string;
  verifiedActorUserId(): Promise<string | null>;
  actorEmail?(actorUserId: string): Promise<string | null>;
  uploadAttachment(input: {
    ticketId: string;
    objectPath: string;
    bytes: Uint8Array;
    contentType: string;
  }): Promise<"CREATED" | "REPLAYED">;
  removeAttachment(objectPath: string): Promise<void>;
  createTicket(input: FeedbackTicketCreateInput): Promise<FeedbackTicketCreateResult>;
}>;

type PreparedAttachment = Readonly<{
  bytes: Uint8Array;
  metadata: FeedbackAttachmentMetadata;
}>;

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,200}$/;

export async function handleFeedbackSubmission(
  request: Request,
  dependencies: FeedbackTicketDependencies,
): Promise<Response> {
  const traceId = dependencies.traceId?.() ?? crypto.randomUUID();
  const headers = {
    "cache-control": "private, no-store",
    "x-trace-id": traceId,
  };

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json("FEEDBACK_BODY_INVALID", 400, traceId, headers);
  }

  const type = parseFeedbackType(form.get("type"));
  const priority = parseFeedbackPriority(form.get("priority"));
  const subject = normalizeFeedbackSubject(form.get("subject"));
  const description = normalizeFeedbackDescription(form.get("description"));
  const notifyOnShip = parseFeedbackNotify(form.get("notifyOnShip"));

  if (!type) return json("FEEDBACK_TYPE_INVALID", 400, traceId, headers);
  if (!priority) return json("FEEDBACK_PRIORITY_INVALID", 400, traceId, headers);
  if (!subject) return json("FEEDBACK_SUBJECT_INVALID", 400, traceId, headers);
  if (!description) return json("FEEDBACK_DESCRIPTION_INVALID", 400, traceId, headers);
  if (notifyOnShip === null) {
    return json("FEEDBACK_NOTIFY_INVALID", 400, traceId, headers);
  }

  const sanitizedContext = sanitizeFeedbackContext(form.get("context"));
  if (!sanitizedContext.ok) {
    return json("FEEDBACK_CONTEXT_INVALID", 400, traceId, headers);
  }

  const attachmentValues = form.getAll("attachments");
  const fileValues = attachmentValues.length
    ? attachmentValues
    : form.getAll("attachment");
  const files = fileValues.filter(
    (value): value is File => value instanceof File && value.size > 0,
  );
  if (files.length > FEEDBACK_LIMITS.attachments) {
    return json("FEEDBACK_ATTACHMENT_COUNT_INVALID", 400, traceId, headers);
  }

  let totalBytes = 0;
  for (const file of files) {
    const issue = feedbackAttachmentIssue(file, totalBytes);
    if (issue) return json(issue, 400, traceId, headers);
    totalBytes += file.size;
  }

  let actorUserId: string | null = null;
  try {
    actorUserId = await dependencies.verifiedActorUserId();
  } catch {
    actorUserId = null;
  }

  let contactEmail: string | null = null;
  if (notifyOnShip) {
    const suppliedEmail = form.get("contactEmail");
    const actorEmail =
      actorUserId && dependencies.actorEmail
        ? await dependencies.actorEmail(actorUserId)
        : null;
    const candidate =
      (typeof suppliedEmail === "string" ? suppliedEmail.trim() : "") ||
      actorEmail?.trim() ||
      "";
    if (!candidate) {
      return json("FEEDBACK_EMAIL_REQUIRED", 400, traceId, headers);
    }
    if (candidate.length > 254 || !EMAIL_PATTERN.test(candidate)) {
      return json("FEEDBACK_EMAIL_INVALID", 400, traceId, headers);
    }
    contactEmail = candidate.toLowerCase();
  }

  const canonical = JSON.stringify({
    type,
    priority,
    subject,
    description,
    notifyOnShip,
    contactEmail,
    context: sanitizedContext.value,
    attachments: files.map((file) => ({
      type: file.type,
      size: file.size,
      name: safeAttachmentFileName(file.name),
    })),
  });
  const suppliedKey = request.headers.get("idempotency-key")?.trim();
  const idempotencyKey =
    suppliedKey && IDEMPOTENCY_KEY_PATTERN.test(suppliedKey)
      ? suppliedKey
      : `feedback:${sha256Hex(canonical)}`;
  const ticketId = uuidFromKey(idempotencyKey);

  const prepared: PreparedAttachment[] = [];
  try {
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const sha256 = sha256Hex(bytes);
      const extension = attachmentExtensionFor(file.type);
      if (!extension) {
        return json("FEEDBACK_ATTACHMENT_TYPE_UNSUPPORTED", 400, traceId, headers);
      }
      prepared.push({
        bytes,
        metadata: {
          objectPath: `${ticketId}/${sha256}.${extension}`,
          fileName: safeAttachmentFileName(file.name),
          contentType: file.type.trim().toLowerCase(),
          byteSize: bytes.byteLength,
          sha256,
        },
      });
    }
  } catch {
    return json("FEEDBACK_ATTACHMENT_READ_FAILED", 400, traceId, headers);
  }

  const uploadedPaths: string[] = [];
  for (const attachment of prepared) {
    try {
      const result = await dependencies.uploadAttachment({
        ticketId,
        objectPath: attachment.metadata.objectPath,
        bytes: attachment.bytes,
        contentType: attachment.metadata.contentType,
      });
      if (result === "CREATED") uploadedPaths.push(attachment.metadata.objectPath);
    } catch {
      await cleanupUploaded(uploadedPaths, dependencies);
      return json("FEEDBACK_STORAGE_FAILED", 500, traceId, headers);
    }
  }

  let created: FeedbackTicketCreateResult;
  try {
    created = await dependencies.createTicket({
      ticketId,
      actorUserId,
      contactEmail,
      type,
      priority,
      subject,
      description,
      notifyOnShip,
      context: sanitizedContext.value,
      attachments: prepared.map((attachment) => attachment.metadata),
      idempotencyKey,
    });
  } catch (error) {
    await cleanupUploaded(uploadedPaths, dependencies);
    const failure = createFailure(error);
    return json(failure.code, failure.status, traceId, headers);
  }

  return Response.json(
    {
      ticketId: created.ticketId,
      saved: created.saved,
      attachmentCount: prepared.length,
      message: created.saved
        ? "Feedback submitted."
        : "Feedback was already submitted.",
      traceId,
    },
    {
      status: created.saved ? 201 : 200,
      headers,
    },
  );
}

function sha256Hex(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

function uuidFromKey(key: string): string {
  const bytes = Uint8Array.from(createHash("sha256").update(key).digest().subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Buffer.from(bytes).toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

async function cleanupUploaded(
  objectPaths: readonly string[],
  dependencies: FeedbackTicketDependencies,
): Promise<void> {
  for (const objectPath of [...objectPaths].reverse()) {
    try {
      await dependencies.removeAttachment(objectPath);
    } catch {
      // Cleanup is best-effort. The original failure is returned to the caller.
    }
  }
}

function createFailure(error: unknown): Readonly<{ code: string; status: number }> {
  const message = String((error as { message?: unknown } | null)?.message ?? "");
  if (message.includes("FEEDBACK_IDEMPOTENCY_CONFLICT")) {
    return { code: "FEEDBACK_CONFLICT", status: 409 };
  }
  if (
    message.includes("FEEDBACK_INPUT_INVALID") ||
    message.includes("FEEDBACK_ATTACHMENT") ||
    message.includes("FEEDBACK_EMAIL_INVALID")
  ) {
    return { code: "FEEDBACK_SUBMISSION_INVALID", status: 400 };
  }
  return { code: "FEEDBACK_SUBMISSION_FAILED", status: 500 };
}

function json(
  code: string,
  status: number,
  traceId: string,
  headers: Readonly<Record<string, string>>,
): Response {
  return Response.json({ code, traceId }, { status, headers });
}

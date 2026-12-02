export const FEEDBACK_TYPES = ["Bug", "Feature", "Improvement"] as const;
export const FEEDBACK_PRIORITIES = ["Urgent", "High", "Medium", "Low"] as const;

export type FeedbackType = (typeof FEEDBACK_TYPES)[number];
export type FeedbackPriority = (typeof FEEDBACK_PRIORITIES)[number];

export const FEEDBACK_LIMITS = {
  subject: 100,
  description: 2000,
  attachments: 3,
  attachmentBytes: 4 * 1024 * 1024,
  totalAttachmentBytes: 4 * 1024 * 1024,
  contextChars: 4000,
} as const;

export const FEEDBACK_ATTACHMENT_EXTENSIONS: Readonly<
  Record<string, string>
> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export type FeedbackAttachmentMetadata = Readonly<{
  objectPath: string;
  fileName: string;
  contentType: string;
  byteSize: number;
  sha256: string;
}>;

export type FeedbackContext = Record<string, unknown>;

export type FeedbackSubmissionInput = Readonly<{
  type: FeedbackType;
  priority: FeedbackPriority;
  subject: string;
  description: string;
  notifyOnShip: boolean;
  context: FeedbackContext;
  attachments: readonly FeedbackAttachmentMetadata[];
}>;

export type SanitizedFeedbackContext =
  | Readonly<{ ok: true; value: FeedbackContext }>
  | Readonly<{ ok: false }>;

function trimmedString(value: unknown): string | null {
  return typeof value === "string" ? value.trim() : null;
}

export function parseFeedbackType(value: unknown): FeedbackType | null {
  const candidate = trimmedString(value);
  return FEEDBACK_TYPES.find((type) => type === candidate) ?? null;
}

export function parseFeedbackPriority(value: unknown): FeedbackPriority | null {
  const candidate = trimmedString(value);
  return FEEDBACK_PRIORITIES.find((priority) => priority === candidate) ?? null;
}

export function normalizeFeedbackSubject(value: unknown): string | null {
  const subject = trimmedString(value);
  if (!subject || subject.length > FEEDBACK_LIMITS.subject) return null;
  return subject;
}

export function normalizeFeedbackDescription(value: unknown): string | null {
  const description = trimmedString(value);
  if (!description || description.length > FEEDBACK_LIMITS.description) return null;
  return description;
}

export function parseFeedbackNotify(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === null || value === undefined) return false;
  const candidate = trimmedString(value)?.toLowerCase() ?? "";
  if (["true", "1", "on", "yes"].includes(candidate)) return true;
  if (["", "false", "0", "off", "no"].includes(candidate)) return false;
  return null;
}

export function attachmentExtensionFor(contentType: string): string | null {
  return FEEDBACK_ATTACHMENT_EXTENSIONS[contentType.trim().toLowerCase()] ?? null;
}

export function safeAttachmentFileName(value: unknown): string {
  const raw = trimmedString(value) ?? "attachment";
  return (
    raw
      .split(/[\\/]/)
      .pop()
      ?.replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 255) || "attachment"
  );
}

export function feedbackAttachmentIssue(
  file: Readonly<{ type: string; size: number }>,
  currentTotalBytes: number,
): string | null {
  if (!attachmentExtensionFor(file.type)) return "FEEDBACK_ATTACHMENT_TYPE_UNSUPPORTED";
  if (file.size <= 0 || file.size > FEEDBACK_LIMITS.attachmentBytes) {
    return "FEEDBACK_ATTACHMENT_TOO_LARGE";
  }
  if (currentTotalBytes + file.size > FEEDBACK_LIMITS.totalAttachmentBytes) {
    return "FEEDBACK_TOTAL_ATTACHMENTS_TOO_LARGE";
  }
  return null;
}

const CONTEXT_STRING_KEYS = [
  "route",
  "referrer",
  "userAgent",
  "viewport",
  "projectId",
  "signId",
  "appVersion",
  "submittedAt",
] as const;

const CONTEXT_ARRAY_KEYS = ["recentJobIds"] as const;

export function sanitizeFeedbackContext(raw: unknown): SanitizedFeedbackContext {
  let source: unknown = raw;
  if (typeof raw === "string") {
    if (!raw.trim()) return { ok: true, value: {} };
    try {
      source = JSON.parse(raw);
    } catch {
      return { ok: false };
    }
  }
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return { ok: false };
  }

  const record = source as Record<string, unknown>;
  const value: FeedbackContext = {};

  for (const key of CONTEXT_STRING_KEYS) {
    const candidate = record[key];
    if (candidate === null || candidate === undefined) continue;
    if (typeof candidate === "string" && candidate.length <= 500) {
      value[key] = candidate;
      continue;
    }
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      value[key] = String(candidate);
      continue;
    }
    return { ok: false };
  }

  for (const key of CONTEXT_ARRAY_KEYS) {
    const candidate = record[key];
    if (candidate === null || candidate === undefined) continue;
    if (
      !Array.isArray(candidate) ||
      candidate.length > 10 ||
      candidate.some((item) => typeof item !== "string" || item.length > 120)
    ) {
      return { ok: false };
    }
    value[key] = [...candidate];
  }

  if (JSON.stringify(value).length > FEEDBACK_LIMITS.contextChars) {
    return { ok: false };
  }
  return { ok: true, value };
}

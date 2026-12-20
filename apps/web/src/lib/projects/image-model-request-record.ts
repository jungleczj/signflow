import { createHash, randomUUID } from "node:crypto";

export type ImageModelRequestRecord = Readonly<{
  requestId: string;
  routeKey: string;
  provider: "GOOGLE";
  modelId: string;
  requestHash: string;
  promptText: string;
  textParts: readonly Readonly<{ index: number; role: string; text: string }>[];
  imageInputs: readonly Readonly<{
    index: number;
    role: string;
    label: string;
    mimeType: string;
    hash: string;
    byteLength: number;
  }>[];
  requestOptions: Readonly<Record<string, unknown>>;
}>;

export type RecordImageModelRequest = (
  record: ImageModelRequestRecord,
) => Promise<void>;
export type ScopedImageModelRequestRecord = Readonly<{
  jobKind: "MOCKUP" | "CLEANUP";
  jobId: string;
  leaseToken: string;
  attemptNo: number | null;
  stage: "GENERATE" | "REFINE" | "REVIEW" | "SCENE" | "CLASSIFY" | "DETECT";
  mode: "DAY" | "NIGHT" | "PAIR" | "SOURCE";
  request: ImageModelRequestRecord;
}>;

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Capture the exact final provider body, never headers, credentials or image bytes. */
export function imageModelRequestRecord(
  profile: Readonly<{ routeKey: string; provider: "GOOGLE"; modelId: string }>,
  requestBody: string,
): ImageModelRequestRecord {
  const body = object(JSON.parse(requestBody));
  const contents = Array.isArray(body.contents)
    ? body.contents
    : [{ role: "user", parts: body.input }];
  const textParts: { index: number; role: string; text: string }[] = [];
  const imageInputs: {
    index: number;
    role: string;
    label: string;
    mimeType: string;
    hash: string;
    byteLength: number;
  }[] = [];
  let index = 0;
  for (const raw of contents) {
    const content = object(raw),
      role = typeof content.role === "string" ? content.role : "user";
    if (!Array.isArray(content.parts))
      throw new Error("AI_PROMPT_REQUEST_INVALID");
    let label = "";
    for (const rawPart of content.parts) {
      const part = object(rawPart);
      if (typeof part.text === "string") {
        textParts.push({ index, role, text: part.text });
        // A review label is a standalone part ("ELEMENT_1_DAY_DETAIL:").
        // Generation and Cleanup can append a description after their suffix.
        label =
          /^([A-Z][A-Z0-9_]* (?:image|reference)):/.exec(part.text)?.[1] ??
          /^([A-Z][A-Z0-9_]*):$/.exec(part.text)?.[1] ??
          "";
      } else {
        const inline = object(part.inlineData);
        const data =
          typeof inline.data === "string"
            ? inline.data
            : part.type === "image"
              ? part.data
              : null;
        const mimeType = inline.mimeType ?? part.mime_type;
        if (
          typeof data !== "string" ||
          typeof mimeType !== "string" ||
          !/^image\/(png|jpeg|webp)$/.test(mimeType)
        )
          throw new Error("AI_PROMPT_REQUEST_INVALID");
        const bytes = Buffer.from(data, "base64");
        imageInputs.push({
          index,
          role,
          label: label || `IMAGE_${imageInputs.length + 1}`,
          mimeType,
          hash: createHash("sha256").update(bytes).digest("hex"),
          byteLength: bytes.length,
        });
        label = "";
      }
      index++;
    }
  }
  if (!textParts.length) throw new Error("AI_PROMPT_REQUEST_INVALID");
  const requestOptions: Record<string, unknown> = {};
  for (const key of [
    "generationConfig",
    "generation_config",
    "response_format",
    "store",
  ])
    if (Object.hasOwn(body, key)) requestOptions[key] = body[key];
  return {
    requestId: randomUUID(),
    routeKey: profile.routeKey,
    provider: profile.provider,
    modelId: profile.modelId,
    requestHash: createHash("sha256").update(requestBody).digest("hex"),
    promptText: textParts.map((part) => part.text).join("\n\n"),
    textParts,
    imageInputs,
    requestOptions,
  };
}

/** A database outage cannot leave a paid image job waiting indefinitely. */
export async function persistImageModelRequest(
  profile: Readonly<{ routeKey: string; provider: "GOOGLE"; modelId: string }>,
  requestBody: string,
  record: RecordImageModelRequest | undefined,
): Promise<void> {
  if (!record) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      record(imageModelRequestRecord(profile, requestBody)),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error("AI_PROMPT_RECORD_TIMEOUT")),
          5000,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

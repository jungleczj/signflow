import "server-only";

import sharp from "sharp";

export type MockupModelProfile = Readonly<{
  routeKey: string;
  provider: "GOOGLE";
  modelId: string;
  status: "APPROVED" | "PENDING_EVALUATION";
  evaluatedAt: string | null;
  endpoint: string;
  timeoutMs: number;
  maxInputBytes: number;
  maxOutputBytes: number;
  unitCostMicros: number | null;
}>;

export type MockupProviderImage = Readonly<{
  bytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
}>;

export type MockupProviderResult = Readonly<{
  bytes: Uint8Array;
  usage: Readonly<Record<string, number>>;
}>;

const PROVIDER_HOST = "generativelanguage.googleapis.com";
const CANDIDATE_MODEL_ID = "gemini-nano-banana-2.1";

export async function generateMockupImage(
  input: Readonly<{
    profile: MockupModelProfile;
    apiKey: string;
    prompt: string;
    cleanPlate: MockupProviderImage;
    artwork: MockupProviderImage;
    placementReference: MockupProviderImage;
    currentRender?: MockupProviderImage;
    fetcher?: typeof fetch;
  }>,
): Promise<MockupProviderResult> {
  const { profile } = input;
  if (
    profile.routeKey !== "image.mockup.generate" ||
    profile.provider !== "GOOGLE" ||
    (profile.status !== "APPROVED" &&
      profile.status !== "PENDING_EVALUATION") ||
    (profile.status === "APPROVED" &&
      (profile.evaluatedAt === null ||
        !Number.isFinite(Date.parse(profile.evaluatedAt)))) ||
    (profile.status === "PENDING_EVALUATION" &&
      (profile.evaluatedAt !== null ||
        profile.modelId !== CANDIDATE_MODEL_ID)) ||
    !/^[a-zA-Z0-9._-]+$/.test(profile.modelId)
  ) {
    throw new Error("MOCKUP_MODEL_NOT_APPROVED");
  }
  const endpoint = new URL(profile.endpoint);
  if (
    endpoint.protocol !== "https:" ||
    endpoint.hostname !== PROVIDER_HOST ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash ||
    endpoint.pathname !== `/v1beta/models/${profile.modelId}:generateContent`
  ) {
    throw new Error("MOCKUP_MODEL_ENDPOINT_INVALID");
  }
  if (
    !input.apiKey ||
    !input.prompt ||
    input.prompt.length > 12_000 ||
    !Number.isSafeInteger(profile.timeoutMs) ||
    profile.timeoutMs < 1 ||
    profile.timeoutMs > 180_000 ||
    !Number.isSafeInteger(profile.maxInputBytes) ||
    profile.maxInputBytes < 1 ||
    profile.maxInputBytes > 36 * 1024 * 1024 ||
    !Number.isSafeInteger(profile.maxOutputBytes) ||
    profile.maxOutputBytes < 1 ||
    profile.maxOutputBytes > 16 * 1024 * 1024
  ) {
    throw new Error("MOCKUP_MODEL_CONFIG_INVALID");
  }
  const inputs = [
    { label: "CLEAN_PLATE", image: input.cleanPlate },
    { label: "ARTWORK", image: input.artwork },
    { label: "PLACEMENT_REFERENCE", image: input.placementReference },
    ...(input.currentRender
      ? [{ label: "CURRENT_RENDER", image: input.currentRender }]
      : []),
  ];
  if (
    inputs.some(({ image }) => !image.bytes.length) ||
    inputs.reduce((size, { image }) => size + image.bytes.length, 0) >
      profile.maxInputBytes
  ) {
    throw new Error("MOCKUP_MODEL_INPUT_INVALID");
  }
  const parts = [
    { text: input.prompt },
    ...inputs.flatMap(({ label, image }) => [
      { text: `${label} image:` },
      {
        inlineData: {
          mimeType: image.mimeType,
          data: Buffer.from(image.bytes).toString("base64"),
        },
      },
    ]),
  ];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), profile.timeoutMs);
  let response: Response;
  let bodyText = "";
  try {
    response = await (input.fetcher ?? fetch)(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": input.apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseModalities: ["IMAGE"] },
      }),
      signal: controller.signal,
      redirect: "error",
      cache: "no-store",
    });
    if (response.ok) bodyText = await response.text();
  } catch {
    throw new Error(
      controller.signal.aborted
        ? "MOCKUP_PROVIDER_TIMEOUT"
        : "MOCKUP_PROVIDER_REQUEST_FAILED",
    );
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    throw new Error(
      response.status === 429
        ? "MOCKUP_PROVIDER_RATE_LIMITED"
        : "MOCKUP_PROVIDER_FAILED",
    );
  }
  if (bodyText.length > Math.ceil(profile.maxOutputBytes * 1.5) + 65536) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(bodyText);
  } catch {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const body = asRecord(payload);
  const candidates = body.candidates;
  if (!Array.isArray(candidates) || candidates.length !== 1) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const candidate = asRecord(candidates[0]);
  const content = asRecord(candidate.content);
  const responseParts = content.parts;
  if (!Array.isArray(responseParts)) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const images = responseParts
    .map((part) => asRecord(part).inlineData)
    .filter((part) => part !== undefined);
  if (images.length !== 1) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const output = asRecord(images[0]);
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(
      String(output.mimeType),
    ) ||
    typeof output.data !== "string" ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(output.data)
  ) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const binary = Buffer.from(output.data, "base64");
  if (!binary.length || binary.length > profile.maxOutputBytes) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const expectedFormat: Record<string, string> = {
    "image/png": "png",
    "image/jpeg": "jpeg",
    "image/webp": "webp",
  };
  const metadata = await sharp(binary, {
    failOn: "error",
    limitInputPixels: 40_000_000,
  }).metadata();
  if (
    metadata.format !== expectedFormat[String(output.mimeType)] ||
    !metadata.width ||
    !metadata.height ||
    (metadata.pages ?? 1) !== 1
  ) {
    throw new Error("MOCKUP_PROVIDER_OUTPUT_INVALID");
  }
  const usage = asRecord(body.usageMetadata);
  return {
    bytes: new Uint8Array(binary),
    usage: Object.fromEntries(
      ["promptTokenCount", "candidatesTokenCount", "totalTokenCount"]
        .filter(
          (key) =>
            typeof usage[key] === "number" &&
            Number.isSafeInteger(usage[key]) &&
            (usage[key] as number) >= 0,
        )
        .map((key) => [key, usage[key] as number]),
    ),
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

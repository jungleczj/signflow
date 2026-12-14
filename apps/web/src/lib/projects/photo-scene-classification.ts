import "server-only";
import {
  persistImageModelRequest,
  type RecordImageModelRequest,
} from "./image-model-request-record";
import { PHOTO_SCENE_CLASSIFICATION_PROMPT } from "./mockup-scene-prompts";

import { createHash } from "node:crypto";
import sharp from "sharp";
import { createServerSecretSupabaseClient } from "../supabase/server-secret";
import { PROJECT_ASSET_BUCKET } from "./project-assets";

export type PhotoScene = "DAY" | "NIGHT";

type SceneProfile = Readonly<{
  routeKey: string;
  provider: string;
  modelId: string;
  status: string;
  evaluatedAt: string | null;
  endpoint: string;
  timeoutMs: number;
  maxInputBytes: number;
  maxOutputBytes: number;
}>;

type SceneContext = Readonly<{
  state: "CLAIMED";
  claimToken: string;
  photoVersionId: string;
  path: string;
  hash: string;
  mimeType: string;
  profile: SceneProfile;
}>;

/** A persisted classification is keyed to the root photo's immutable content hash. */
export async function ensurePhotoSceneClassification(
  photoVersionId: string,
  originalBytes?: Uint8Array,
  fetcher: typeof fetch = fetch,
  recordRequest?: RecordImageModelRequest,
): Promise<PhotoScene | null> {
  const client = createServerSecretSupabaseClient();
  const { data, error } = await client.rpc("claim_photo_scene", {
    p_photo_version_id: photoVersionId,
  });
  if (error) {
    const knownCode =
      /\bPHOTO_SCENE_(?:BUDGET_EXHAUSTED|BUDGET_CONFIG_INVALID|MODEL_NOT_APPROVED)\b/.exec(
        error.message,
      )?.[0];
    throw new Error(
      error.code === "PGRST202"
        ? "PHOTO_SCENE_SCHEMA_UNAVAILABLE"
        : (knownCode ?? "PHOTO_SCENE_CONTEXT_FAILED"),
    );
  }
  const claimed = data as Record<string, unknown> | null;
  if (
    claimed?.state === "CLASSIFIED" &&
    (claimed.scene === "DAY" || claimed.scene === "NIGHT")
  )
    return claimed.scene;
  if (claimed?.state === "AMBIGUOUS")
    return resolveAmbiguousScene(client, photoVersionId);
  if (claimed?.state === "IN_PROGRESS") {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const pending = await client.rpc("photo_scene_context", {
        p_photo_version_id: photoVersionId,
      });
      if (pending.error) throw new Error("PHOTO_SCENE_CONTEXT_FAILED");
      const row = pending.data as Record<string, unknown> | null;
      if (
        row?.state === "CLASSIFIED" &&
        (row.scene === "DAY" || row.scene === "NIGHT")
      )
        return row.scene;
      if (row?.state === "AMBIGUOUS")
        return resolveAmbiguousScene(client, photoVersionId);
    }
    throw new Error("PHOTO_SCENE_IN_PROGRESS");
  }
  const context = parseContext(data);
  try {
    let bytes = originalBytes;
    if (!bytes) {
      const downloaded = await client.storage
        .from(PROJECT_ASSET_BUCKET)
        .download(context.path);
      if (
        downloaded.error ||
        !downloaded.data ||
        downloaded.data.size > 12 * 1024 * 1024
      )
        throw new Error("PHOTO_SCENE_SOURCE_READ_FAILED");
      bytes = new Uint8Array(await downloaded.data.arrayBuffer());
    }
    if (
      !bytes.length ||
      createHash("sha256").update(bytes).digest("hex") !== context.hash
    )
      throw new Error("PHOTO_SCENE_SOURCE_MISMATCH");

    const { scene, confidence } = await classifyPhotoScene(
      bytes,
      context.profile,
      process.env.GEMINI_API_KEY ?? "",
      fetcher,
      async () => {
        const started = await client.rpc("begin_photo_scene_call", {
          p_photo_version_id: context.photoVersionId,
          p_claim_token: context.claimToken,
        });
        if (started.error) throw new Error("PHOTO_SCENE_CLAIM_STALE");
      },
      recordRequest ??
        (async (request) => {
          const recorded = await client.rpc("record_ai_image_request_prompt", {
            p_job_kind: "PHOTO",
            p_job_id: context.photoVersionId,
            p_lease_token: context.claimToken,
            p_attempt_no: null,
            p_stage: "CLASSIFY",
            p_mode: "SOURCE",
            p_request: request,
          });
          if (recorded.error || recorded.data !== request.requestId)
            throw new Error("AI_PROMPT_WRITE_UNCONFIRMED");
        }),
    );
    const saved = await client.rpc("record_photo_scene", {
      p_photo_version_id: context.photoVersionId,
      p_hash: context.hash,
      p_claim_token: context.claimToken,
      p_scene: scene,
      p_confidence: confidence,
      p_model_id: context.profile.modelId,
    });
    if (saved.error || (saved.data !== "DAY" && saved.data !== "NIGHT"))
      throw new Error("PHOTO_SCENE_SAVE_FAILED");
    return saved.data;
  } catch (error) {
    const code =
      error instanceof Error &&
      /^PHOTO_SCENE_[A-Z0-9_]{1,70}$/.test(error.message)
        ? error.message
        : "PHOTO_SCENE_FAILED";
    await client.rpc("fail_photo_scene", {
      p_photo_version_id: context.photoVersionId,
      p_claim_token: context.claimToken,
      p_error_code: code,
    });
    throw error;
  }
}

async function resolveAmbiguousScene(
  client: ReturnType<typeof createServerSecretSupabaseClient>,
  photoVersionId: string,
): Promise<null> {
  // Only a stored low-confidence model response is a known outcome. A timeout,
  // transport failure or worker crash remains blocked to avoid paid retries.
  const outcome = await client.rpc("read_photo_scene_uncertain_outcome", {
    p_photo_version_id: photoVersionId,
  });
  if (!outcome.error && outcome.data === true) return null;
  throw new Error("PHOTO_SCENE_PAID_SUBMISSION_AMBIGUOUS");
}

function parseContext(value: unknown): SceneContext {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("PHOTO_SCENE_CONTEXT_INVALID");
  const row = value as Record<string, unknown>;
  const p = row.profile;
  if (!p || typeof p !== "object" || Array.isArray(p))
    throw new Error("PHOTO_SCENE_CONTEXT_INVALID");
  const profile = p as Record<string, unknown>;
  if (
    row.state !== "CLAIMED" ||
    typeof row.claimToken !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(row.claimToken) ||
    typeof row.photoVersionId !== "string" ||
    !/^[1-9]\d*$/.test(row.photoVersionId) ||
    typeof row.hash !== "string" ||
    !/^[a-f0-9]{64}$/.test(row.hash) ||
    typeof row.path !== "string" ||
    !/^\d+\/project-assets\/[a-f0-9]{64}$/.test(row.path) ||
    !row.path.endsWith(row.hash) ||
    !["image/jpeg", "image/png", "image/webp"].includes(String(row.mimeType)) ||
    profile.routeKey !== "image.photo.scene_classify" ||
    profile.provider !== "GOOGLE" ||
    profile.modelId !== "gemini-3.8-flash" ||
    !["APPROVED", "PENDING_EVALUATION"].includes(String(profile.status)) ||
    (profile.status === "APPROVED" && !profile.evaluatedAt) ||
    profile.endpoint !==
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent" ||
    !Number.isSafeInteger(profile.timeoutMs) ||
    Number(profile.timeoutMs) < 1 ||
    Number(profile.timeoutMs) > 30000 ||
    !Number.isSafeInteger(profile.maxInputBytes) ||
    Number(profile.maxInputBytes) < 1 ||
    Number(profile.maxInputBytes) > 2 * 1024 * 1024 ||
    !Number.isSafeInteger(profile.maxOutputBytes) ||
    Number(profile.maxOutputBytes) < 1 ||
    Number(profile.maxOutputBytes) > 4096
  )
    throw new Error("PHOTO_SCENE_CONTEXT_INVALID");
  return row as SceneContext;
}

/** Resize a diagnostic thumbnail without changing its raster encoding or alpha. */
export async function preparePhotoSceneModelInput(
  bytes: Uint8Array,
  maxInputBytes: number,
): Promise<
  Readonly<{
    bytes: Buffer;
    mimeType: "image/png" | "image/jpeg" | "image/webp";
  }>
> {
  try {
    const metadata = await sharp(bytes, {
      failOn: "error",
      limitInputPixels: 40_000_000,
    }).metadata();
    if (
      (metadata.pages ?? 1) !== 1 ||
      !["png", "jpeg", "webp"].includes(metadata.format)
    )
      throw new Error("PHOTO_SCENE_INPUT_INVALID");
    const mimeType =
      metadata.format === "jpeg"
        ? "image/jpeg"
        : metadata.format === "webp"
          ? "image/webp"
          : "image/png";
    for (const size of [1024, 768, 512, 384]) {
      const image = sharp(bytes, {
        failOn: "error",
        limitInputPixels: 40_000_000,
      })
        .rotate()
        .resize({
          width: size,
          height: size,
          fit: "inside",
          withoutEnlargement: true,
        });
      const output =
        metadata.format === "jpeg"
          ? await image.jpeg({ quality: 78 }).toBuffer()
          : metadata.format === "webp"
            ? await image.webp({ lossless: true }).toBuffer()
            : await image.png({ compressionLevel: 9 }).toBuffer();
      if (output.length > 0 && output.length <= maxInputBytes)
        return { bytes: output, mimeType };
    }
  } catch {
    throw new Error("PHOTO_SCENE_INPUT_INVALID");
  }
  throw new Error("PHOTO_SCENE_INPUT_INVALID");
}

async function classifyPhotoScene(
  bytes: Uint8Array,
  profile: SceneProfile,
  apiKey: string,
  fetcher: typeof fetch,
  beginCall: () => Promise<void>,
  recordRequest?: RecordImageModelRequest,
): Promise<Readonly<{ scene: PhotoScene; confidence: number }>> {
  if (!apiKey) throw new Error("PHOTO_SCENE_CREDENTIAL_MISSING");
  const input = await preparePhotoSceneModelInput(bytes, profile.maxInputBytes);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), profile.timeoutMs);
  let response: Response;
  try {
    const requestBody = JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: PHOTO_SCENE_CLASSIFICATION_PROMPT },
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.bytes.toString("base64"),
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        // Thinking tokens share the output ceiling; a tiny cap can pay
        // for reasoning yet return empty JSON. Keep reasoning low instead.
        thinkingConfig: { thinkingLevel: "low" },
        maxOutputTokens: 2048,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            scene: { type: "STRING", enum: ["DAY", "NIGHT"] },
            confidence: { type: "NUMBER" },
          },
          required: ["scene", "confidence"],
        },
      },
    });
    await persistImageModelRequest(
      { ...profile, provider: "GOOGLE" },
      requestBody,
      recordRequest,
    );
    await beginCall();
    try {
      response = await fetcher(profile.endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: requestBody,
        signal: controller.signal,
        redirect: "error",
        cache: "no-store",
      });
    } catch {
      throw new Error("PHOTO_SCENE_PROVIDER_REQUEST_FAILED");
    }
    if (!response.ok) throw new Error("PHOTO_SCENE_PROVIDER_FAILED");
    let raw: string;
    try {
      raw = await response.text();
    } catch {
      throw new Error("PHOTO_SCENE_PROVIDER_RESPONSE_FAILED");
    }
    if (raw.length > profile.maxOutputBytes)
      throw new Error("PHOTO_SCENE_OUTPUT_INVALID");
    let result: Record<string, unknown>;
    try {
      result = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      throw new Error("PHOTO_SCENE_OUTPUT_INVALID");
    }
    const candidates = result.candidates;
    if (!Array.isArray(candidates) || candidates.length !== 1)
      throw new Error("PHOTO_SCENE_OUTPUT_INVALID");
    const content = (candidates[0] as Record<string, unknown>)
      .content as Record<string, unknown>;
    const parts = content?.parts;
    if (
      !Array.isArray(parts) ||
      typeof (parts[0] as Record<string, unknown>)?.text !== "string"
    )
      throw new Error("PHOTO_SCENE_OUTPUT_INVALID");
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse((parts[0] as { text: string }).text) as Record<
        string,
        unknown
      >;
    } catch {
      throw new Error("PHOTO_SCENE_OUTPUT_INVALID");
    }
    if (
      (parsed.scene !== "DAY" && parsed.scene !== "NIGHT") ||
      typeof parsed.confidence !== "number" ||
      !Number.isFinite(parsed.confidence) ||
      parsed.confidence < 0.7 ||
      parsed.confidence > 1
    )
      throw new Error("PHOTO_SCENE_UNCERTAIN");
    return { scene: parsed.scene, confidence: parsed.confidence };
  } catch (error) {
    if (controller.signal.aborted) throw new Error("PHOTO_SCENE_TIMEOUT");
    if (
      error instanceof Error &&
      /^AI_PROMPT_[A-Z0-9_]{1,70}$/.test(error.message)
    )
      throw error;
    if (
      error instanceof Error &&
      /^PHOTO_SCENE_[A-Z0-9_]{1,70}$/.test(error.message)
    )
      throw error;
    throw new Error("PHOTO_SCENE_OUTPUT_INVALID");
  } finally {
    clearTimeout(timer);
  }
}

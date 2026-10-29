import { createHash } from "node:crypto";
import type { DetectionCandidate } from "./contract";
import { isNormalizedPolygon } from "./contract";
import { fillLocally, type SurfaceSample } from "./pixels";

/**
 * Model access for cleanup. Model identifiers come from configuration so the
 * registry stays the single source of truth; nothing here hardcodes a vendor
 * route beyond the transport shape.
 */

export type CleanupProviderConfig = Readonly<{
  apiKey: string;
  detectModel: string;
  fillModel: string;
  fillMode: "auto" | "generative" | "local";
  baseUrl: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
  /**
   * Reasoning budget for detection. The structured polygon task does not need
   * extended thinking, and every thought token is latency the user waits for.
   * Set to 0 to disable; leave undefined to use the model default.
   */
  thinkingBudget?: number;
}>;

export class CleanupProviderError extends Error {
  constructor(
    readonly code:
      | "DETECTION_FAILED"
      | "DETECTION_EMPTY"
      | "DETECTION_TIMEOUT"
      | "FILL_FAILED"
      | "FILL_UNAVAILABLE",
    message: string,
  ) {
    super(message);
    this.name = "CleanupProviderError";
  }
}

/**
 * The model accepted the request but did not answer within our budget. This is
 * deliberately distinct from a bad answer: the user should be told to retry,
 * not to take a different photo.
 */
export class CleanupTimeoutError extends CleanupProviderError {
  constructor(model: string) {
    super("DETECTION_TIMEOUT", `MODEL_TIMEOUT_${model}`);
    this.name = "CleanupTimeoutError";
  }
}

export type DetectionResult = Readonly<{
  candidates: readonly DetectionCandidate[];
  model: string;
  latencyMs: number;
  inputHash: string;
  promptTokens: number;
  outputTokens: number;
}>;

export type FillResult = Readonly<{
  bytes: Uint8Array;
  provider: string;
  model: string | null;
  latencyMs: number;
}>;

/**
 * How a previous attempt measured. Identical shape to scoreErase's result, but
 * named separately because this is the prompt's input, not a report.
 */
export type FillDefect = Readonly<{
  seamJump: number;
  toneStep: number;
  texture: number;
}>;

const DETECT_SCHEMA = {
  type: "OBJECT",
  properties: {
    signs: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          label: { type: "STRING" },
          confidence: { type: "NUMBER" },
          /** What the sign is mounted on, in the model's own words. */
          context: { type: "STRING" },
          polygon: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: { x: { type: "INTEGER" }, y: { type: "INTEGER" } },
              required: ["x", "y"],
            },
          },
        },
        required: ["label", "confidence", "polygon"],
      },
    },
  },
  required: ["signs"],
} as const;

/**
 * Sign types are listed on purpose.
 *
 * This feature is not "find the fascia sign on a storefront": the photos come
 * from sign surveys, so the same pipeline has to cope with a pylon sign at the
 * roadside, a blade sign over a pavement, a monument sign in a car park, a
 * banner on a fence, vinyl on a window, a wrap on a van or a painted wall sign.
 * Naming the families is what stops the model from only looking for the shape it
 * saw most often, and the "backing panel" paragraph is what keeps the outline on
 * the panel instead of on the letters — that difference is the leftover paint
 * this feature was built to stop.
 */
const DETECT_PROMPT = [
  "You locate the single business sign this photo is about.",
  "A sign is any manufactured marker of a business, in any of its forms: a",
  "fascia or box sign on a shopfront, individual channel letters, a lightbox or",
  "cabinet, a pole or pylon sign, a monument sign, a projecting blade sign, a",
  "banner or vinyl graphic, a painted wall sign, a yard sign, a vehicle graphic,",
  "or an LED or neon display.",
  "A sign is the whole assembly: the backing board, panel or cabinet that",
  "carries the business name, plus every letter, logo, trim, bracket and light",
  "fixture attached to it.",
  "The backing panel is part of the sign even when it is a plain colour and much",
  "larger than the text. When the name is printed on a panel, the outline",
  "follows the outer edge of that panel and never stops at the edges of the",
  "letters.",
  "Include the full visible extent of a shadow clearly cast by the sign, not just the physical sign or backing panel.",
  "Trace the faint outer edge of the sign's cast shadow, especially below the sign's lower edge, including a soft or elongated shadow on the mounting surface.",
  "Exclude unrelated shadows and general changes in wall lighting.",
  "Exclude windows, doors, walls, sky, vehicles, people, reflections, and text",
  "printed on glass or paper that is not the sign itself.",
  "Also describe what the sign is mounted on and what is directly behind it, in",
  "one short phrase and no more than 20 words, for example 'a painted brick wall",
  "above a shopfront window', 'a steel pole beside a road', 'a glass shopfront',",
  "or 'the side panel of a white van'.",
  "Return the outer outline as 4 to 8 points ordered clockwise starting from",
  "the top-left corner, using integer coordinates in a 0-1000 normalized space",
  "where (0,0) is the top-left and (1000,1000) is the bottom-right of the image.",
  "The outline must enclose the entire sign with a small margin on every side.",
  "If no physical sign is visible, return an empty signs array.",
].join(" ");

/**
 * The erase instruction, deliberately scene-neutral.
 *
 * An earlier version said "reconstruct the wall, facade, trim and background",
 * which is right for a shopfront and wrong for a pylon sign in a car park or a
 * van door. The list below is not an instruction to paint those things; it is
 * there so the model does not assume a wall when there is none. What actually
 * decides the surface is the measurement (§ sampleSurroundings) and the scene
 * description the detector returns for this photo.
 */
const FILL_PROMPT = [
  "Remove the business sign covered by the white area of the mask.",
  "Rebuild whatever the sign was covering: the surface it was mounted on and",
  "the background directly behind it. That could be a building wall, a window,",
  "a pole or post, sky, foliage, a road or pavement, a vehicle body, a fence, a",
  "shop interior, or something else entirely — continue whatever is actually",
  "there in this photo.",
  "The white area is deliberately a little larger than the sign, so it also",
  "covers the entire sign-cast shadow, its soft penumbra, brackets and paint at",
  "the edge. Treat the whole white area as surface to be rebuilt, not as a",
  "target to fill with the sign. Remove the shadow completely, including any",
  "faint band directly below the sign's lower edge; no shadow trace may remain",
  "inside the white area.",
  "The reconstruction must continue the surrounding material continuously:",
  "no visible line, seam, step in tone, ghost of the sign, or leftover shadow",
  "anywhere along the boundary of the white area.",
  "Keep every pixel outside the mask byte-identical to the input photo.",
  "Do not add text, logos, objects, people or lighting changes.",
  "Match the existing perspective, material, texture and illumination.",
].join(" ");

/**
 * The model's own description of the scene, made safe to put back in a prompt.
 *
 * It is model output that ends up inside an instruction, so it is treated as
 * untrusted text: one line, no quotes or backticks, no instruction-like
 * punctuation, and short. A long or multi-line value is a sign the model
 * answered a different question, so it is dropped rather than trimmed.
 */
export function cleanSceneContext(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const flat = value
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[`"“”‘’]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (flat.length < 3) return null;
  if (flat.length > 160) return flat.slice(0, 160).replace(/[\s,;:.]+$/, "");
  return flat;
}

function hashBytes(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

async function postJson(
  config: CleanupProviderConfig,
  model: string,
  body: unknown,
  callerSignal?: AbortSignal,
  operation: "DETECT" | "FILL" = "DETECT",
): Promise<{ payload: unknown; latencyMs: number; status: number }> {
  const fetcher = config.fetcher ?? fetch;
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    config.timeoutMs ?? 240_000,
  );
  const signal = callerSignal
    ? AbortSignal.any([callerSignal, controller.signal])
    : controller.signal;
  try {
    const response = await fetcher(
      `${config.baseUrl.replace(/\/$/, "")}/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": config.apiKey,
        },
        body: JSON.stringify(body),
        signal,
      },
    );
    const text = await response.text();
    let payload: unknown = null;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text.slice(0, 400) };
    }
    return {
      payload,
      latencyMs: Date.now() - started,
      status: response.status,
    };
  } catch (error) {
    if (callerSignal?.aborted) {
      throw new DOMException("Request was cancelled", "AbortError");
    }
    if (controller.signal.aborted) throw new CleanupTimeoutError(model);
    if (error instanceof TypeError) {
      throw new CleanupProviderError(
        operation === "DETECT" ? "DETECTION_FAILED" : "FILL_FAILED",
        operation === "DETECT" ? "DETECT_NETWORK_ERROR" : "FILL_NETWORK_ERROR",
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function readJsonText(payload: unknown): string | null {
  const root = payload as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const parts = root?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .map((part) => part.text ?? "")
    .join("")
    .trim();
  if (!text) return null;
  return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
}

/**
 * Ask the model for sign outlines. Coordinates arrive as 0-1000 integers and are
 * normalized here, so an out-of-range or degenerate polygon is dropped rather
 * than trusted.
 */
export async function detectSigns(input: {
  config: CleanupProviderConfig;
  image: Uint8Array;
  mimeType: string;
  signal?: AbortSignal;
}): Promise<DetectionResult> {
  const { payload, latencyMs, status } = await postJson(
    input.config,
    input.config.detectModel,
    {
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: input.mimeType,
                data: Buffer.from(input.image).toString("base64"),
              },
            },
            { text: DETECT_PROMPT },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: DETECT_SCHEMA,
        ...(input.config.thinkingBudget === undefined
          ? {}
          : {
              thinkingConfig: { thinkingBudget: input.config.thinkingBudget },
            }),
      },
    },
    input.signal,
    "DETECT",
  );
  if (status !== 200) {
    throw new CleanupProviderError("DETECTION_FAILED", `DETECT_HTTP_${status}`);
  }
  const text = readJsonText(payload);
  if (!text) throw new CleanupProviderError("DETECTION_EMPTY", "DETECT_EMPTY");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new CleanupProviderError("DETECTION_FAILED", "DETECT_BAD_JSON");
  }
  const rawSigns = (parsed as { signs?: unknown }).signs;
  const candidates: DetectionCandidate[] = [];
  if (Array.isArray(rawSigns)) {
    for (const raw of rawSigns) {
      if (!raw || typeof raw !== "object") continue;
      const sign = raw as Record<string, unknown>;
      const points = Array.isArray(sign.polygon) ? sign.polygon : [];
      const polygon = points.map((point) => {
        const entry = point as Record<string, unknown>;
        return {
          x: Number(entry.x) / 1000,
          y: Number(entry.y) / 1000,
        };
      });
      if (!isNormalizedPolygon(polygon)) continue;
      const confidence = Number(sign.confidence);
      if (!Number.isFinite(confidence)) continue;
      candidates.push({
        label: typeof sign.label === "string" ? sign.label.slice(0, 120) : "",
        confidence: Math.max(0, Math.min(1, confidence)),
        context: cleanSceneContext(sign.context),
        polygon,
      });
    }
  }
  const usage = (payload as { usageMetadata?: Record<string, number> })
    .usageMetadata;
  return {
    candidates,
    model: input.config.detectModel,
    latencyMs,
    inputHash: hashBytes(input.image),
    promptTokens: Number(usage?.promptTokenCount ?? 0),
    outputTokens: Number(usage?.candidateTokenCount ?? 0),
  };
}

/**
 * The dialog offers three repair goals. They exist because the failure modes of
 * a first pass are visually distinct: leftover paint, wrong material, or a
 * visible join. Each one redirects the same fill call instead of just being
 * recorded, which is what makes the second pass worth paying for.
 */
const GOAL_PROMPTS: Record<string, string> = {
  REMOVE_RESIDUAL:
    "The previous attempt left traces of the sign behind. Remove every remaining fragment inside the white area, including partial letters, cut edges, mounting hardware, the full soft penumbra and any faint shadow band directly below the sign's lower edge.",
  REPAIR_TEXTURE:
    "Focus on the material around the white area. Rebuild its texture, grain, joints and weathering so it matches its neighbours exactly and does not look smoother or flatter than them.",
  REPAIR_SEAM:
    "Focus on the boundary of the white area. Make the join invisible: no line, no step in tone, no repeated edge, no halo. The reconstruction must read as one continuous photograph.",
};

export function buildFillPrompt(input?: {
  goal?: string | null;
  note?: string | null;
  /** Measured colour and grain of the surface around the mask. */
  surface?: SurfaceSample | null;
  /** How the previous attempt measured, when this is a retry. */
  defect?: FillDefect | null;
  /**
   * What the sign is mounted on, as described by the detector for this photo.
   * This is what lets one prompt serve a shopfront, a pylon sign and a van
   * door: the scene is not hardcoded here, it is read off the picture.
   */
  context?: string | null;
}): string {
  const parts = [FILL_PROMPT];
  const directed = input?.goal ? GOAL_PROMPTS[input.goal] : undefined;
  if (directed) parts.push(directed);

  const scene = cleanSceneContext(input?.context ?? null);
  if (scene) {
    parts.push(
      `In this photo the sign is mounted on, and directly in front of: ${scene}. Rebuild exactly that.`,
    );
  }

  const anchor = describeSurface(input?.surface ?? null);
  if (anchor) parts.push(anchor);

  const retry = describeDefect(input?.defect ?? null);
  if (retry) parts.push(retry);

  const trimmed = (input?.note ?? "").trim().slice(0, 500);
  if (trimmed) {
    parts.push(`Additional instruction from the reviewer: ${trimmed}`);
  }
  return parts.join(" ");
}

/**
 * The measured surroundings, in words the model can act on.
 *
 * Two numbers do the work: the median colour of the ring outside the mask, and
 * its relief. Both come from the photo, so the model is being told the answer
 * instead of being asked to guess it, and the prompt names the same quantity the
 * compositor corrects afterwards.
 */
function describeSurface(surface: SurfaceSample | null): string | null {
  if (!surface) return null;
  const [red, green, blue] = surface.rgb;
  return (
    `The surface immediately around the white area measures RGB(${red}, ${green}, ${blue}) — ` +
    `${describeColour(surface.rgb)} — and has ${describeGrain(surface.grain)}. ` +
    "Rebuild the area in exactly that colour and with that much visible grain, " +
    "letting the light fall across it the same way."
  );
}

function describeColour(rgb: readonly [number, number, number]): string {
  const [red, green, blue] = rgb;
  const luma = red * 0.2126 + green * 0.7152 + blue * 0.0722;
  const lightness =
    luma > 185 ? "a light" : luma < 80 ? "a dark" : "a mid-tone";
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  if (max - min < 14) return `${lightness} grey`;
  let hue = 0;
  if (max === red) hue = ((green - blue) / (max - min)) * 60;
  else if (max === green) hue = (2 + (blue - red) / (max - min)) * 60;
  else hue = (4 + (red - green) / (max - min)) * 60;
  if (hue < 0) hue += 360;
  const family =
    hue < 45
      ? "orange"
      : hue < 70
        ? "yellow"
        : hue < 165
          ? "green"
          : hue < 255
            ? "blue"
            : "magenta";
  return `${lightness} ${family}`;
}

function describeGrain(grain: number): string {
  if (grain < 1.2) return "an almost flat, matte finish";
  if (grain < 2.5) return "a fine, even grain";
  if (grain < 5) return "a clearly visible surface texture";
  return "a coarse, uneven texture";
}

/**
 * What the previous attempt got wrong, measured rather than described.
 *
 * This is the part of the prompt that only exists because the pipeline scores
 * its own output: attempt two is told the exact number the boundary came back
 * wrong by, so it can correct that instead of being asked again to "make it
 * seamless" and hoping for a different sample.
 */
function describeDefect(defect: FillDefect | null): string | null {
  if (!defect) return null;
  const clauses: string[] = [];
  if (Math.abs(defect.toneStep) >= 3) {
    const direction = defect.toneStep < 0 ? "darker" : "lighter";
    clauses.push(
      `it came out ${direction} than the surrounding surface by about ${Math.round(
        Math.abs(defect.toneStep),
      )} levels out of 255, which reads as a faded rectangle`,
    );
  }
  if (defect.texture < 0.7) {
    clauses.push(
      `it came out about ${Math.round((1 - defect.texture) * 100)} % flatter and smoother than the surrounding surface`,
    );
  }
  if (defect.seamJump >= 4) {
    clauses.push("it left a visible edge along the boundary of the white area");
  }
  if (clauses.length === 0) return null;
  return (
    `This replaces an earlier attempt that was measured and rejected: ${clauses.join("; ")}. ` +
    "Correct exactly those faults this time."
  );
}

async function generateFill(input: {
  config: CleanupProviderConfig;
  image: Uint8Array;
  mimeType: string;
  mask: Uint8Array;
  note?: string | null;
  goal?: string | null;
  surface?: SurfaceSample | null;
  defect?: FillDefect | null;
  context?: string | null;
  /**
   * Replaces the built prompt entirely. Only the prompt evaluation harness sets
   * this; the application always uses buildFillPrompt.
   */
  promptOverride?: string | null;
  signal?: AbortSignal;
}): Promise<FillResult> {
  const { payload, latencyMs, status } = await postJson(
    input.config,
    input.config.fillModel,
    {
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: input.mimeType,
                data: Buffer.from(input.image).toString("base64"),
              },
            },
            {
              inlineData: {
                mimeType: "image/png",
                data: Buffer.from(input.mask).toString("base64"),
              },
            },
            {
              text:
                input.promptOverride ??
                buildFillPrompt({
                  goal: input.goal,
                  note: input.note,
                  surface: input.surface,
                  defect: input.defect,
                  context: input.context,
                }),
            },
          ],
        },
      ],
      generationConfig: { responseModalities: ["IMAGE"] },
    },
    input.signal,
    "FILL",
  );
  if (status !== 200) {
    // 402/403/429 mean "this account cannot call the model", not "this photo
    // failed". Those are the only statuses that justify the local fallback.
    if (status === 402 || status === 403 || status === 429) {
      throw new CleanupProviderError(
        "FILL_UNAVAILABLE",
        `FILL_UNAVAILABLE_${status}`,
      );
    }
    throw new CleanupProviderError("FILL_FAILED", `FILL_HTTP_${status}`);
  }
  const parts =
    (
      payload as {
        candidates?: {
          content?: { parts?: { inlineData?: { data?: string } }[] };
        }[];
      }
    ).candidates?.[0]?.content?.parts ?? [];
  const imagePart = parts.find((part) => part.inlineData?.data);
  if (!imagePart?.inlineData?.data) {
    throw new CleanupProviderError("FILL_FAILED", "FILL_NO_IMAGE");
  }
  return {
    bytes: new Uint8Array(Buffer.from(imagePart.inlineData.data, "base64")),
    provider: "GENERATIVE",
    model: input.config.fillModel,
    latencyMs,
  };
}

/**
 * Produce the erased pixels. In `auto` mode a generative call is attempted
 * first; if the account has no quota or credit we fall back to the local
 * deterministic fill instead of failing the user's request.
 */
export async function eraseSign(input: {
  config: CleanupProviderConfig;
  image: Uint8Array;
  mimeType: string;
  mask: Uint8Array;
  width: number;
  height: number;
  polygon: readonly { x: number; y: number }[];
  /** Mask growth in pixels; the local fill must use the same geometry. */
  marginPx?: number;
  /** Extra instruction from the dialog, appended to the base fill prompt. */
  note?: string | null;
  goal?: string | null;
  /** Measured colour and grain of the surface around the mask. */
  surface?: SurfaceSample | null;
  /** How a previous attempt measured, when this is a retry. */
  defect?: FillDefect | null;
  /** What the sign is mounted on, as described by the detector. */
  context?: string | null;
  /** Prompt evaluation hook; see generateFill. */
  promptOverride?: string | null;
  signal?: AbortSignal;
}): Promise<FillResult> {
  if (input.config.fillMode === "local") {
    const started = Date.now();
    const bytes = await fillLocally({
      source: input.image,
      width: input.width,
      height: input.height,
      polygon: input.polygon,
      marginPx: input.marginPx,
    });
    return {
      bytes,
      provider: "LOCAL_DETERMINISTIC",
      model: null,
      latencyMs: Date.now() - started,
    };
  }
  try {
    return await generateFill(input);
  } catch (error) {
    if (
      input.config.fillMode === "auto" &&
      error instanceof CleanupProviderError &&
      error.code === "FILL_UNAVAILABLE"
    ) {
      const started = Date.now();
      const bytes = await fillLocally({
        source: input.image,
        width: input.width,
        height: input.height,
        polygon: input.polygon,
        marginPx: input.marginPx,
      });
      return {
        bytes,
        provider: "LOCAL_DETERMINISTIC",
        model: null,
        latencyMs: Date.now() - started,
      };
    }
    throw error;
  }
}

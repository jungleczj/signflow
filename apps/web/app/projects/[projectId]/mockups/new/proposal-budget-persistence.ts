import { calculateSavedProposalBudget } from "./proposal-price-client";
import type { ChannelLetterBudgetResult } from "./proposal-price-calculation";
import type { ProposalDetailsProps } from "./proposal-details";
import { parseSavedEstimate } from "../../../../../src/lib/pricing/proposal-budget-estimate-http";

// Retry just the failed preview GET. Replaying the whole load would also
// repeat successful price book reads and could mix different generations.
export const readPreview: typeof fetch = async (url, init) => {
  if (
    typeof url !== "string" ||
    !url.startsWith("/api/") ||
    (init?.method ?? "GET") !== "GET"
  )
    return fetch(url, init);
  try {
    const response = await fetch(url, init);
    if (
      response.redirected ||
      response.headers.has("Retry-After") ||
      ![408, 500, 502, 503, 504].includes(response.status)
    )
      return response;
    void response.body?.cancel().catch(() => {});
  } catch (error) {
    if (!(error instanceof TypeError) || init?.signal?.aborted) throw error;
  }
  await new Promise((resolve) => setTimeout(resolve, 300));
  init?.signal?.throwIfAborted();
  return fetch(url, init);
};

export type SavedProposalBudgetScope = Readonly<{
  projectId: string;
  signId: string;
  photoId: string;
  generationId: string;
}>;

export type PersistedBudgetInput = Pick<
  ProposalDetailsProps,
  | "signType"
  | "elements"
  | "widthInches"
  | "illumination"
  | "mounting"
  | "accuracy"
> &
  SavedProposalBudgetScope;

export type LoadedBudget = Readonly<{
  result: ChannelLetterBudgetResult;
  savedAt: string | null;
  persisted: boolean;
}>;

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function budgetInputHash(
  result: ChannelLetterBudgetResult,
  hash: (value: string) => Promise<string> = sha256,
): Promise<string> {
  const { pricingBookVersion, inputs } = result.trace;
  return hash(
    JSON.stringify({
      pricingBookVersion,
      items: inputs.items.map((item) => ({
        letterCount: item.letterCount,
        heightInches: item.heightInches,
        kind: item.kind ?? "TEXT",
      })),
      illumination: inputs.illumination,
      mounting: inputs.mounting,
      racewayLengthInches: inputs.racewayLengthInches,
      accuracy: inputs.accuracy,
    }),
  );
}

export async function savePersistedBudget(
  details: PersistedBudgetInput,
  result: ChannelLetterBudgetResult,
  fetcher: typeof fetch,
): Promise<void> {
  const inputHash = await budgetInputHash(result);
  const response = await fetcher(
    `/api/projects/${details.projectId}/budget-estimate`,
    {
      method: "PUT",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        signId: details.signId,
        photoId: details.photoId,
        generationId: details.generationId,
        pricingBookVersion: result.trace.pricingBookVersion,
        inputHash,
        estimate: {
          totalCents: result.estimate.totalCents,
          materialsCents: result.estimate.materialsCents,
          laborCents: result.estimate.laborCents,
          installationCents: result.estimate.installationCents,
          addOnsCents: result.estimate.addOnsCents,
          subtotalCents: result.estimate.subtotalCents,
        },
        idempotencyKey: crypto.randomUUID(),
      }),
    },
  );
  if (!response.ok || record(await response.json())?.ok !== true)
    throw new Error("The estimate could not be saved.");
}

export async function loadPersistedBudget(
  details: PersistedBudgetInput,
  fetcher: typeof fetch,
  mode: "SAVED" | "PREVIEW" = "SAVED",
): Promise<LoadedBudget | null> {
  // Preview is a read-only estimate for the displayed generation. Never use a
  // different generation's price, or fill missing card sizes from the layout.
  if (
    mode === "PREVIEW" &&
    details.elements?.some((item) => !item.widthInches || !item.heightInches)
  )
    return null;
  const savedOnly =
    mode === "SAVED" ||
    details.accuracy === "VISUAL_ONLY" ||
    details.elements?.some((item) => item.accuracy === "VISUAL_ONLY");
  const query = new URLSearchParams({
    signId: details.signId,
    photoId: details.photoId,
    generationId: details.generationId,
  });
  const response = await fetcher(
    `/api/projects/${details.projectId}/budget-estimate?${query.toString()}`,
    { credentials: "same-origin", cache: "no-store" },
  );
  if (!response.ok) return null;
  const body: unknown = await response.json();
  const payload = record(body);
  const saved = payload ? record(payload.saved) : null;
  if (!saved && (savedOnly || payload?.saved !== null)) return null;

  // The scoped GET must succeed before reading the organization's price book.
  // Only an exact match is a saved estimate. A new Refine can show a budget
  // without changing the project, published price or signature record.
  const result = await calculateSavedProposalBudget(details, fetcher);
  const matches =
    saved &&
    result.trace.pricingBookVersion === saved.pricingBookVersion &&
    (await budgetInputHash(result)) === saved.inputHash;
  const checked = matches ? parseSavedEstimate(saved) : null;
  const persisted =
    !!checked &&
    Object.entries(checked.estimate).every(
      ([key, value]) =>
        result.estimate[key as keyof typeof result.estimate] === value,
    );
  if (!persisted && savedOnly) return null;
  return { result, persisted, savedAt: persisted ? checked.savedAt : null };
}

import { calculateSavedProposalBudget } from "./proposal-price-client";
import type { ChannelLetterBudgetResult } from "./proposal-price-calculation";
import type { ProposalDetailsProps } from "./proposal-details";

export type SavedProposalBudgetScope = Readonly<{
  projectId: string;
  signId: string;
  photoId: string;
  generationId: string;
}>;

export type PersistedBudgetInput = Pick<
  ProposalDetailsProps,
  "signType" | "elements" | "widthInches" | "illumination" | "mounting" | "accuracy"
> &
  SavedProposalBudgetScope;

export type LoadedBudget = Readonly<{
  result: ChannelLetterBudgetResult;
  savedAt: string | null;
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
  if (!response.ok) throw new Error("The estimate could not be saved.");
}

export async function loadPersistedBudget(
  details: PersistedBudgetInput,
  fetcher: typeof fetch,
): Promise<LoadedBudget | null> {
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
  if (!saved || typeof saved.inputHash !== "string") return null;

  // Recompute from live specification prices; a changed spec or price book no longer matches.
  const result = await calculateSavedProposalBudget(details, fetcher);
  const currentHash = await budgetInputHash(result);
  if (
    currentHash !== saved.inputHash ||
    result.trace.pricingBookVersion !== saved.pricingBookVersion
  )
    return null;
  return {
    result,
    savedAt: typeof saved.savedAt === "string" ? saved.savedAt : null,
  };
}

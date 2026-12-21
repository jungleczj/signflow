import { validPricingBookValues } from "../../../../../src/lib/pricing/pricing-settings-http";
import {
  calculateChannelLetterBudget,
  type ChannelLetterBudgetResult,
} from "./proposal-price-calculation";
import type { ProposalDetailsProps } from "./proposal-details";

type PriceInput = Pick<
  ProposalDetailsProps,
  | "signType"
  | "elements"
  | "widthInches"
  | "illumination"
  | "mounting"
  | "accuracy"
>;

export class ProposalPricingInputError extends Error {}

export async function calculateSavedProposalBudget(
  details: PriceInput,
  fetcher: typeof fetch = fetch,
): Promise<ChannelLetterBudgetResult> {
  const elements = details.elements ?? [];
  const supported = (value: string) =>
    /^channel[\s-]*(?:letters|shape(?:\s*\(beta\))?)$/i.test(value.trim());
  if (
    !supported(details.signType) ||
    !elements.length ||
    elements.some(
      (element) => element.signType && !supported(element.signType),
    ) ||
    elements.some(
      (item) =>
        !item.id.startsWith("text:") &&
        !item.id.startsWith("artwork:") &&
        item.label !== "Artwork",
    )
  )
    throw new ProposalPricingInputError(
      "Pricing is available for configured Channel Letters and Channel Shape artwork.",
    );
  // The book has one lighting mode and raceway length per calculation.
  // Never silently reuse the primary card's terms for a different build.
  if (
    elements.some(
      (item) =>
        (item.illumination && item.illumination !== details.illumination) ||
        (item.mounting && item.mounting !== details.mounting),
    )
  )
    throw new ProposalPricingInputError(
      "Calculate separate estimates for different lighting or mounting options.",
    );
  const items = elements.map((element) => ({
    letterCount: element.id.startsWith("text:")
      ? (element.letterCount ?? 0)
      : 1,
    heightInches: element.heightInches ?? 0,
    kind: element.id.startsWith("text:")
      ? ("TEXT" as const)
      : ("ARTWORK" as const),
  }));
  if (
    items.some((item) => item.letterCount < 1 || item.heightInches <= 0) ||
    !details.illumination ||
    !details.mounting
  )
    throw new ProposalPricingInputError(
      "Complete the sign dimensions, lighting and mounting first.",
    );
  const racewayLengthInches = /raceway/i.test(details.mounting)
    ? details.widthInches
    : null;
  if (
    /raceway/i.test(details.mounting) &&
    (!racewayLengthInches || racewayLengthInches <= 0)
  )
    throw new ProposalPricingInputError(
      "A configured overall width is required for raceway pricing.",
    );

  const response = await fetcher("/api/pricing-settings", {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error("Saved pricing settings could not be loaded.");
  const book: unknown = await response.json();
  if (
    !book ||
    typeof book !== "object" ||
    !("values" in book) ||
    !("version" in book) ||
    !validPricingBookValues(book.values) ||
    !Number.isSafeInteger(book.version) ||
    Number(book.version) < 1
  )
    throw new Error("Save an organization price book before calculating.");

  const result = calculateChannelLetterBudget({
    values: book.values,
    bookVersion: Number(book.version),
    items,
    illumination: details.illumination,
    mounting: details.mounting,
    racewayLengthInches,
    accuracy: details.accuracy,
  });
  if (!result)
    throw new ProposalPricingInputError("The selected sign needs more verified pricing inputs.");
  return result;
}

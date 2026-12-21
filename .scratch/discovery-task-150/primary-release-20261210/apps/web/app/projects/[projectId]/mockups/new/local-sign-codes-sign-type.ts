import type { MockupPromptSpec } from "@signflow/vertical-signage";
import type { ProposalDetailsProps } from "./proposal-details";

/** Use only a saved composition or one unambiguous, measured element type. */
export function localSignCodeTypeForMockup(
  composition: Readonly<{ spec: MockupPromptSpec }> | null | undefined,
  details: ProposalDetailsProps | null | undefined,
  draftType?: string | null,
): string | null {
  const selectedType = draftType?.trim();
  if (selectedType) return selectedType;
  const savedType = composition?.spec.signType?.trim();
  if (savedType) return savedType;

  const elementTypes = new Set(
    details?.elements
      ?.map((element) => element.signType?.trim())
      .filter((type): type is string => Boolean(type)) ?? [],
  );
  return elementTypes.size === 1 ? [...elementTypes][0]! : null;
}

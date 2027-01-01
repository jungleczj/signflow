import {
  validateMockupTextLineInput,
  type MockupTextLineInput,
} from "@signflow/vertical-signage/mockup-text-composition";

export type MockupCardUpdate = Readonly<{
  kind: "artwork" | "text" | "batch";
  id: string;
  expectedCurrentJobId: string | null;
}>;

const positiveId = (id: unknown): id is string =>
  typeof id === "string" &&
  /^[1-9]\d{0,18}$/.test(id) &&
  BigInt(id) <= 9223372036854775807n;

export function isMockupCardUpdate(value: unknown): value is MockupCardUpdate {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const card = value as Record<string, unknown>;
  return (
    Object.keys(card).length === 3 &&
    typeof card.id === "string" &&
    ((card.kind === "artwork" && positiveId(card.id)) ||
      (card.kind === "text" && /^[A-Za-z0-9._:-]{1,100}$/.test(card.id)) ||
      (card.kind === "batch" && card.id === "all")) &&
    (card.expectedCurrentJobId === null ||
      positiveId(card.expectedCurrentJobId))
  );
}

export function readMockupCardTextArtworkVersionIds(
  value: unknown,
): readonly string[] | undefined {
  if (!Array.isArray(value) || value.length > 20 || !value.every(positiveId))
    return undefined;
  return [...new Set(value)];
}

/** Read the editable text fields of a saved card layer without exposing its storage metadata. */
export function readMockupCardTextLines(
  value: unknown,
): readonly MockupTextLineInput[] | undefined {
  if (!Array.isArray(value) || value.length > 20) return undefined;
  const ids = new Set<string>();
  try {
    return value.map((entry: unknown) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry))
        throw new Error("MOCKUP_CARD_TEXT_INVALID");
      const line = entry as Record<string, unknown>;
      const parsed = validateMockupTextLineInput({
        id: line.id,
        text: line.text,
        signType: line.signType,
        ...(line.support !== undefined ? { support: line.support } : {}),
        ...(line.film !== undefined ? { film: line.film } : {}),
        ...(line.cabinet !== undefined ? { cabinet: line.cabinet } : {}),
        fontFamily: line.fontFamily,
        fontWeight: line.fontWeight,
        outline: line.outline,
        spacing: line.spacing,
        ...(line.stackSpacing === undefined
          ? {}
          : { stackSpacing: line.stackSpacing }),
        lighting: line.lighting,
        mount: line.mount,
        material: line.material,
        faceColor: line.faceColor,
        returnColor: line.returnColor,
        ledColor: line.ledColor,
        placement: line.placement,
      });
      if (ids.has(parsed.id)) throw new Error("MOCKUP_CARD_TEXT_INVALID");
      ids.add(parsed.id);
      return parsed;
    });
  } catch {
    return undefined;
  }
}

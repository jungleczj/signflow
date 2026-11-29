/** Only published element identities are exposed; private card bounds stay in the job. */
const MAX_RENDERED_ELEMENTS = 40;

const artworkId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[1-9]\d{0,18}$/.test(value) &&
  BigInt(value) <= 9223372036854775807n;

const textLineId = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9._:-]{1,100}$/.test(value);

function readRenderedIds(
  value: unknown,
  valid: (value: unknown) => value is string,
): readonly string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (
    !Array.isArray(value) ||
    value.length > MAX_RENDERED_ELEMENTS ||
    !value.every(valid) ||
    new Set(value).size !== value.length
  ) return undefined;
  return value;
}

export const readRenderedArtworkVersionIds = (value: unknown) =>
  readRenderedIds(value, artworkId);

export const readRenderedTextLineIds = (value: unknown) =>
  readRenderedIds(value, textLineId);

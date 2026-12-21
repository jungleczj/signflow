import { encodeCursor } from "./cursor";

const tieBreakerCounts: Readonly<Record<string, number>> = Object.freeze({
  "austin.sign_banner_permits": 1,
  "austin.construction_permits.commercial": 1,
  "austin.certificates_of_occupancy": 1,
  "texas.sales_tax_locations.austin": 2,
});

export function createBootstrapCursor(
  sourceKey: string,
  since: string,
): string {
  const tieBreakerCount = tieBreakerCounts[sourceKey];
  if (!tieBreakerCount) throw new Error("SOURCE_NOT_REGISTERED");

  const parsed = new Date(since);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("SOURCE_BOOTSTRAP_DATE_INVALID");
  }

  return encodeCursor({
    value: parsed.toISOString().slice(0, -1),
    tieBreakers: Array.from({ length: tieBreakerCount }, () => "0"),
  });
}

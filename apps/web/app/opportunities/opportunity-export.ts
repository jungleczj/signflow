import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";

const columns = [
  "Business",
  "Address",
  "Signal",
  "Signal date",
  "Score",
  "Bucket",
  "Sources",
  "Evidence URLs",
] as const;

export function opportunitiesToCsv(
  records: readonly OpportunityRecord[],
): string {
  const rows = records.map((record) => [
    record.businessName,
    record.address,
    record.signal,
    record.signalDate,
    record.score ?? "",
    record.bucket,
    record.sourceCount,
    record.evidence.map(({ url }) => url).join(" "),
  ]);
  return [columns, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n");
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

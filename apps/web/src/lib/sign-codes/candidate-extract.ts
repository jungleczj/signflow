import type { OfficialSourceCheck } from "./official-source-check";

type SourceText = Readonly<{ url: string; text: string }>;
type Field = Readonly<{
  proposedValue: string;
  condition: string;
  excerpt: string;
  sourceUrl: string;
}>;

export type SignCodeCandidate = Readonly<{
  status: "UNREVIEWED";
  jurisdictionKey: string;
  sourceSha256: string;
  fields: Readonly<{ maxArea: Field; permit: Field; height: Field }>;
}>;

function excerpt(text: string, needle: RegExp): string | null {
  const match = needle.exec(text);
  if (!match || match.index === undefined) return null;
  const start = Math.max(0, match.index - 110);
  const end = Math.min(text.length, match.index + match[0].length + 250);
  return text.slice(start, end).trim().slice(0, 900);
}

/** Narrow, source-bound extraction. A candidate is never a published rule. */
export function extractSignCodeCandidate(
  key: string,
  check: Pick<
    OfficialSourceCheck,
    "outcome" | "sourceSha256" | "allSourcesFetched"
  >,
  sources: readonly SourceText[],
): SignCodeCandidate | null {
  if (
    key !== "US:TX:CITY:FORT_WORTH:GENERAL" ||
    check.outcome !== "PENDING_REVIEW" ||
    !check.allSourcesFetched ||
    !check.sourceSha256
  )
    return null;
  const permit = sources.find(
    (source) =>
      source.url ===
      "https://www.fortworthtexas.gov/departments/development-services/permits/sign",
  );
  const code = sources.find(
    (source) =>
      source.url ===
      "https://codelibrary.amlegal.com/codes/ftworth/latest/ftworth_tx/0-0-0-38831",
  );
  if (!permit || !code) return null;
  const permitExcerpt = excerpt(permit.text, /sign permits?/i);
  const areaExcerpt = excerpt(
    code.text,
    /(?:10\s*(?:%|percent)).{0,300}?(?:500\s*(?:square\s*feet|sq\.?\s*ft))/i,
  );
  const heightExcerpt = excerpt(
    code.text,
    /(?:roof\s+signs?|signs?\s+may\s+be\s+installed\s+upon\s+the\s+roof).{0,500}?(?:4|four)\s*(?:feet|ft)/i,
  );
  if (
    !permitExcerpt ||
    permitExcerpt.length < 20 ||
    !areaExcerpt ||
    areaExcerpt.length < 20 ||
    !heightExcerpt ||
    heightExcerpt.length < 20
  )
    return null;
  return {
    status: "UNREVIEWED",
    jurisdictionKey: key,
    sourceSha256: check.sourceSha256,
    fields: {
      maxArea: {
        proposedValue: "10% of facade; cap 500 sq ft per facade",
        condition:
          "Only attached on-premise signs under the cited Fort Worth section; verify zoning and exceptions, including the tall-building alternative.",
        excerpt: areaExcerpt,
        sourceUrl: code.url,
      },
      permit: {
        proposedValue: "City sign permit; fees vary by sign",
        condition:
          "Check the current city fee schedule and the sign's area, height and electrical details before quoting a fee.",
        excerpt: permitExcerpt,
        sourceUrl: permit.url,
      },
      height: {
        proposedValue:
          "Roof sign: up to 4 ft above roof; wall sign height varies",
        condition:
          "Roof-sign condition only; do not apply it to a wall sign. Check frontage, projection and zoning separately.",
        excerpt: heightExcerpt,
        sourceUrl: code.url,
      },
    },
  };
}

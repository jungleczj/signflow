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

const NUMBER_WORDS: Readonly<Record<string, string>> = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  fifteen: "15",
  twenty: "20",
  twentyfive: "25",
  thirty: "30",
  fifty: "50",
  hundred: "100",
  twohundred: "200",
};

const NUMBER =
  "(?:\\d[\\d,]*(?:\\.\\d+)?|" + Object.keys(NUMBER_WORDS).join("|") + ")";

const AREA_PATTERN = new RegExp(
  `(?:maximum|max(?:imum)?|no more than|not exceed|cap(?:ped)? at|limited to)[^.]{0,180}?(${NUMBER})\\s*(?:square feet|sq\\.?\\s*ft)`,
  "i",
);
const HEIGHT_PATTERN = new RegExp(
  `(?:maximum|max(?:imum)?|no more than|not exceed|limited to|extend(?:s)?)[^.]{0,180}?(${NUMBER})\\s*(?:feet|ft)\\b`,
  "i",
);
const PERMIT_REQUIRED_PATTERN =
  /(?:sign\s+permits?|permits?)[^.]{0,100}?\b(?:required|must be obtained)\b/i;
const PERMIT_EXEMPT_PATTERN =
  /(?:no|not)\s+(?:sign\s+)?permit\s+required|exempt(?:ed)?\s+from\s+(?:a\s+)?(?:sign\s+)?permit/i;

const CONDITION =
  "Live source parse; confirm jurisdiction, zoning, sign classification and current code before use.";

function normalizeNumber(value: string): string {
  const lower = value.toLowerCase().replace(/[\s,]/g, "");
  return NUMBER_WORDS[lower] ?? lower;
}

function excerpt(text: string, pattern: RegExp): string | null {
  const match = pattern.exec(text);
  if (!match || match.index === undefined) return null;
  const start = Math.max(0, match.index - 110);
  const end = Math.min(text.length, match.index + match[0].length + 250);
  return text.slice(start, end).replace(/\s+/g, " ").trim().slice(0, 900);
}

type Extracted = Readonly<{
  proposedValue: string;
  excerpt: string;
  sourceUrl: string;
}>;

function firstMatch(
  sources: readonly SourceText[],
  pattern: RegExp,
  value: (match: RegExpExecArray) => string,
): Extracted | null {
  for (const source of sources) {
    const match = pattern.exec(source.text);
    if (!match || match.index === undefined) continue;
    const localExcerpt = excerpt(source.text, pattern);
    if (!localExcerpt || localExcerpt.length < 20) continue;
    return {
      proposedValue: value(match),
      excerpt: localExcerpt,
      sourceUrl: source.url,
    };
  }
  return null;
}

/** Source-bound extraction for any city. A candidate is never a published rule. */
export function extractSignCodeCandidate(
  key: string,
  check: Pick<
    OfficialSourceCheck,
    "outcome" | "sourceSha256" | "allSourcesFetched"
  >,
  sources: readonly SourceText[],
): SignCodeCandidate | null {
  if (
    check.outcome !== "PENDING_REVIEW" ||
    !check.allSourcesFetched ||
    !check.sourceSha256 ||
    !sources.length
  )
    return null;

  const area = firstMatch(sources, AREA_PATTERN, (match) =>
    `${normalizeNumber(match[1]!)} sq ft`,
  );
  const height = firstMatch(sources, HEIGHT_PATTERN, (match) =>
    `${normalizeNumber(match[1]!)} ft`,
  );
  const permit =
    firstMatch(sources, PERMIT_REQUIRED_PATTERN, () => "Permit required") ??
    firstMatch(sources, PERMIT_EXEMPT_PATTERN, () =>
      "Permit not required for qualifying signs",
    );
  if (!area || !height || !permit) return null;

  return {
    status: "UNREVIEWED",
    jurisdictionKey: key,
    sourceSha256: check.sourceSha256,
    fields: {
      maxArea: {
        proposedValue: area.proposedValue,
        condition: CONDITION,
        excerpt: area.excerpt,
        sourceUrl: area.sourceUrl,
      },
      permit: {
        proposedValue: permit.proposedValue,
        condition: CONDITION,
        excerpt: permit.excerpt,
        sourceUrl: permit.sourceUrl,
      },
      height: {
        proposedValue: height.proposedValue,
        condition: CONDITION,
        excerpt: height.excerpt,
        sourceUrl: height.sourceUrl,
      },
    },
  };
}

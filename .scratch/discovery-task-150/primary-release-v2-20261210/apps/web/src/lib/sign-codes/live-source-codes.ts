import { request as httpsRequest } from "node:https";

import type { SignCodeCandidate } from "./candidate-extract";
import { STATE_SIGN_CODE_REFERENCES } from "./catalog";
import type { LocalSignCodesResult } from "./index";

/**
 * Generic conversion from a live, source-bound parse into the same UI shape as
 * an archived snapshot. Nothing here invents a value that was not extracted.
 */

function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function liveCandidateToCodes(
  candidate: SignCodeCandidate,
  checkedAt: Date = new Date(),
): LocalSignCodesResult {
  const stateCode = /^US:([A-Z]{2}):/.exec(candidate.jurisdictionKey)?.[1] ?? "";
  const cityMatch =
    /^US:[A-Z]{2}:CITY:([A-Z_]+):GENERAL$/.exec(candidate.jurisdictionKey)?.[1] ??
    null;
  const stateName = STATE_SIGN_CODE_REFERENCES[stateCode]?.stateName ?? stateCode;
  const city = cityMatch ? titleCase(cityMatch) : stateName;
  const reviewedAt = checkedAt.toISOString().slice(0, 10);
  const fields = candidate.fields;
  const sources = Array.from(
    new Map(
      [fields.maxArea.sourceUrl, fields.permit.sourceUrl, fields.height.sourceUrl].map(
        (url) => [url, { title: "Live official source", url }],
      ),
    ).values(),
  );

  return {
    stateCode: stateCode || null,
    stateName: stateName || null,
    jurisdictionText: cityMatch ? `${city}, ${stateCode}` : stateName,
    status: "MUNICIPAL_REFERENCE",
    reviewedAt,
    sources,
    guidance: [
      `Area: ${fields.maxArea.excerpt}`,
      `Permit: ${fields.permit.excerpt}`,
      `Height: ${fields.height.excerpt}`,
    ],
    maxArea: `${fields.maxArea.proposedValue} — ${fields.maxArea.condition}`,
    permit: `${fields.permit.proposedValue} — ${fields.permit.condition}`,
    height: `${fields.height.proposedValue} — ${fields.height.condition}`,
    summary: {
      applicability: `${city} live official-source parse · Confirm zone & classification`,
      maxArea: {
        value: fields.maxArea.proposedValue,
        condition: fields.maxArea.condition,
      },
      permit: {
        value: fields.permit.proposedValue,
        condition: fields.permit.condition,
      },
      height: {
        value: fields.height.proposedValue,
        condition: fields.height.condition,
      },
    },
    scope: "MUNICIPAL_CONDITIONAL",
    limitations: [
      "Live parsed from official source text; this is not a published snapshot, permit approval or fee quote.",
      "Confirm city jurisdiction, zoning, sign classification, dimensions and the current code before applying any value.",
    ],
  };
}

/** Direct HTTPS fetch that bypasses a broken global proxy agent in dev/server runtimes. */
export function officialSourceFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const url = new URL(
    typeof input === "string" || input instanceof URL ? input.toString() : input.url,
  );
  if (url.protocol !== "https:")
    return Promise.reject(new Error("OFFICIAL_SOURCE_PROTOCOL_INVALID"));

  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      url,
      {
        method: init.method ?? "GET",
        headers: Object.fromEntries(new Headers(init.headers).entries()),
        agent: false,
      },
      (response) => {
        const location = response.headers.location;
        if (
          location &&
          response.statusCode &&
          response.statusCode >= 300 &&
          response.statusCode < 400
        ) {
          response.resume();
          resolve(
            officialSourceFetch(new URL(location, url).toString(), init),
          );
          return;
        }
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () =>
          resolve(
            new Response(Buffer.concat(chunks), {
              status: response.statusCode ?? 502,
              headers: Object.fromEntries(
                Object.entries(response.headers).filter(
                  ([, value]) => value !== undefined,
                ) as [string, string][],
              ),
            }),
          ),
        );
        response.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end();
  });
}

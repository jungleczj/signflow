import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

import {
  resolveLocalSignCodes,
  normalizeUsState,
  STATE_SIGN_CODE_REFERENCES,
} from "./index";

const STATE_CODES = [
  "AL",
  "AK",
  "AZ",
  "AR",
  "CA",
  "CO",
  "CT",
  "DE",
  "FL",
  "GA",
  "HI",
  "ID",
  "IL",
  "IN",
  "IA",
  "KS",
  "KY",
  "LA",
  "ME",
  "MD",
  "MA",
  "MI",
  "MN",
  "MS",
  "MO",
  "MT",
  "NE",
  "NV",
  "NH",
  "NJ",
  "NM",
  "NY",
  "NC",
  "ND",
  "OH",
  "OK",
  "OR",
  "PA",
  "RI",
  "SC",
  "SD",
  "TN",
  "TX",
  "UT",
  "VT",
  "VA",
  "WA",
  "WV",
  "WI",
  "WY",
  "DC",
];

describe("official sign-code references", () => {
  it("keeps every published source traceable to the reviewed repository report", () => {
    const report = readFileSync(
      new URL(
        "../../../../../docs/research/us-local-sign-codes-2026-11-22.md",
        import.meta.url,
      ),
      "utf8",
    );
    for (const reference of Object.values(STATE_SIGN_CODE_REFERENCES)) {
      for (const source of reference.sources) {
        expect(
          report,
          `${reference.stateCode}: source absent from reviewed evidence`,
        ).toContain(source.url);
      }
    }
  });

  it("resolves all 50 states and DC to dated, sourced state guidance without invented local limits", () => {
    expect(Object.keys(STATE_SIGN_CODE_REFERENCES).sort()).toEqual(
      [...STATE_CODES].sort(),
    );
    for (const code of STATE_CODES) {
      const result = resolveLocalSignCodes({
        state: code,
        city: "Project city",
      });
      expect(result.stateCode).toBe(code);
      expect(result.stateName).toBeTruthy();
      expect(result.jurisdictionText).toBe(`Project city, ${code}`);
      expect(result.scope).toBe("STATE_REFERENCE_ONLY");
      expect(result.reviewedAt).toBe("2026-11-22");
      expect(result.sources.length).toBeGreaterThan(0);
      expect(
        result.sources.every(
          (source) =>
            source.url.startsWith("https://") && source.title.length > 0,
        ),
      ).toBe(true);
      expect(result.guidance.length).toBeGreaterThan(0);
      expect(result.maxArea).not.toBe("Local review required");
      expect(result.permit).not.toBe("Local review required");
      expect(result.height).not.toBe("Local review required");
      expect(result.summary.applicability).toBe(
        "Official sign requirements for this location",
      );
      expect(result.limitations.join(" ")).toContain("site conditions");
    }
  });

  it.each([
    [" ut ", "UT"],
    ["uTaH", "UT"],
    [" NEW   YORK ", "NY"],
    ["washington", "WA"],
    ["District of Columbia", "DC"],
    ["Washington, DC", "DC"],
  ])(
    "normalizes the explicit state %s without address guessing",
    (value, expected) => {
      expect(normalizeUsState(value)).toBe(expected);
    },
  );

  it("does not keep the last state's guidance when a sign has no usable state", () => {
    const previous = resolveLocalSignCodes({ state: "Utah", city: "Sandy" });
    expect(previous.stateCode).toBe("UT");
    for (const state of [
      null,
      "",
      "  ",
      "Ontario",
      "TX 78701",
      "CA, USA",
      "Utopia",
    ]) {
      const result = resolveLocalSignCodes({
        state,
        address: "123 Example Street, Austin, TX",
      });
      expect(result.stateCode).toBeNull();
      expect(result.sources).toEqual([]);
      expect(result.reviewedAt).toBeNull();
      expect(result.maxArea).toBe("Location required");
      expect(result.guidance.join(" ")).not.toContain("UDOT");
    }
  });

  it("does not treat a Canadian region abbreviation as California", () => {
    const result = resolveLocalSignCodes({ state: "CA", country: "Canada" });
    expect(result.status).toBe("UNSUPPORTED_LOCATION");
    expect(result.stateCode).toBeNull();
    expect(result.sources).toEqual([]);
    expect(
      resolveLocalSignCodes({
        state: "CA",
        country: "United States of America",
      }).stateCode,
    ).toBe("CA");
  });

  it("replaces sources and jurisdiction when the selected sign moves between states", () => {
    const utah = resolveLocalSignCodes({ state: "UT", city: "Sandy" });
    const pennsylvania = resolveLocalSignCodes({
      state: "Pennsylvania",
      city: "Philadelphia",
    });
    expect(pennsylvania.stateCode).toBe("PA");
    expect(pennsylvania.jurisdictionText).toBe("Philadelphia, PA");
    expect(pennsylvania.sources).not.toEqual(utah.sources);
    expect(pennsylvania.guidance.join(" ")).not.toContain("Utah");
    expect(utah.stateCode).toBe("UT");
  });

  it("derives permit results from official guidance without a local-review placeholder", () => {
    const nebraska = resolveLocalSignCodes({ state: "NE" });
    const pennsylvania = resolveLocalSignCodes({ state: "PA" });
    const oregon = resolveLocalSignCodes({ state: "OR" });
    expect(nebraska.summary.permit.value).not.toBe("Local review required");
    expect(pennsylvania.summary.permit.value).not.toBe("Local review required");
    expect(oregon.summary.permit.value).not.toBe("Local review required");
    expect(nebraska.sources).not.toEqual(oregon.sources);
  });

  it("marks Tennessee's unread current rules as requiring review, never a current permission result", () => {
    const result = resolveLocalSignCodes({ state: "TN" });
    expect(result.status).toBe("STATE_REVIEW_REQUIRED");
    expect(result.summary.applicability).toBe(
      "Official sign requirements for this location",
    );
    expect(
      result.sources.some((source) => /historical/i.test(source.title)),
    ).toBe(true);
    expect(result.permit).not.toBe("Local review required");
  });

  it("shows Fontana's conditional commercial wall-sign rules and actual permit items for Channel Shape", () => {
    const result = resolveLocalSignCodes({
      state: "CA",
      city: "Fontana",
      signType: "Channel Shape (Beta)",
    });
    expect(result.scope).toBe("MUNICIPAL_CONDITIONAL");
    expect(result.status).toBe("MUNICIPAL_REFERENCE");
    expect(result.maxArea).toContain("1 sq ft per linear ft");
    expect(result.maxArea).toContain("100/150 sq ft");
    expect(result.height).toContain("eave line");
    expect(result.permit).toContain("$105");
    expect(result.permit).toContain("$71");
    expect(result.permit).toContain("other fees extra");
    expect(result.guidance.join(" ")).toContain("C-1/C-2/RMU/FBC");
    expect(result.limitations.join(" ")).toMatch(/sign program/i);
    expect(
      result.sources.some((source) =>
        source.url.includes("fontanaca.gov/DocumentCenter/View/48598"),
      ),
    ).toBe(true);
    expect(
      result.sources.some((source) => source.title.includes("30-743")),
    ).toBe(true);
  });

  it("summarizes Fontana values briefly while keeping the applicability and extra-fee conditions", () => {
    const result = resolveLocalSignCodes({
      state: "CA",
      city: "Fontana",
      signType: "Channel Shape (Beta)",
    });
    expect(result.summary).toEqual({
      applicability: "Commercial wall signs · Confirm zone / sign program",
      maxArea: {
        value: "1 sq ft / frontage ft",
        condition: "<100 ft: cap 100 sq ft · ≥100 ft: cap 150 sq ft",
      },
      permit: {
        value: "$105 + $71",
        condition: "Wall permit + issuance · Extra fees apply",
      },
      height: {
        value: "At/below eave line",
        condition: "Letter-height rules apply",
      },
    });
    expect(resolveLocalSignCodes({ state: null }).summary.maxArea.value).toBe(
      "Location required",
    );
    const pylon = resolveLocalSignCodes({
      state: "CA",
      city: "Fontana",
      signType: "pylon-signs",
    });
    expect(pylon.summary.permit.value).not.toContain("$105");
    expect(pylon.summary.maxArea.condition).not.toContain("100 sq ft");
  });

  it("matches Fontana only by explicit California city and does not apply wall limits to pylon signs", () => {
    const otherCity = resolveLocalSignCodes({
      state: "CA",
      city: "Ontario",
      signType: "channel-shape",
    });
    const otherState = resolveLocalSignCodes({
      state: "WI",
      city: "Fontana",
      signType: "channel-shape",
    });
    const noCity = resolveLocalSignCodes({
      state: "CA",
      address: "123 Example Street, Fontana, CA",
      signType: "channel-shape",
    });
    for (const result of [otherCity, otherState, noCity])
      expect(result.scope).toBe("STATE_REFERENCE_ONLY");
    const pylon = resolveLocalSignCodes({
      state: "California",
      city: " FONTANA ",
      signType: "pylon-signs",
    });
    expect(pylon.scope).toBe("MUNICIPAL_CONDITIONAL");
    expect(pylon.maxArea).not.toContain("100/150");
    expect(pylon.permit).not.toContain("$105");
    expect(
      pylon.sources.some((source) => source.title.includes("Fontana")),
    ).toBe(true);
  });

  it("shows Fort Worth's conditional three-field rules from reviewed official sources", () => {
    const result = resolveLocalSignCodes({
      state: "TX",
      city: "Fort Worth",
      signType: "channel-letters",
    });
    expect(result.scope).toBe("MUNICIPAL_CONDITIONAL");
    expect(result.status).toBe("MUNICIPAL_REFERENCE");
    expect(result.jurisdictionText).toBe("Fort Worth, TX");
    expect(result.maxArea).toContain("10%");
    expect(result.maxArea).toContain("500 sq ft");
    expect(result.height).toContain("4 ft above roof");
    expect(result.permit).toContain("$33");
    expect(result.reviewedAt).toBe("2026-11-27");
    expect(result.summary).toEqual({
      applicability:
        "Fort Worth attached signs · Confirm zone, classification & exceptions",
      maxArea: {
        value: "10% facade; cap 500 sq ft",
        condition: "E–K districts; >15 ft: 1.5 sq ft/ft; 1,340 sq ft tenant cap",
      },
      permit: {
        value: "$33 + area/height/electrical",
        condition: "Separate permit per sign; total needs dimensions & amps",
      },
      height: {
        value: "Roof: max 4 ft above roof",
        condition: "No single wall height; check frontage, 3 ft projection",
      },
    });
    expect(
      result.sources.some((source) =>
        source.url.includes("amlegal.com/codes/ftworth"),
      ),
    ).toBe(true);
    expect(
      result.sources.some((source) =>
        source.url.includes("fortworthtexas.gov/departments/development-services/permits/sign"),
      ),
    ).toBe(true);
    expect(result.limitations.join(" ")).toMatch(/not a permit approval|neither a permit approval/i);
    expect(result.limitations.join(" ")).toMatch(/zoning district/i);
  });

  it("matches Fort Worth only by explicit Texas city, never by address text or another city", () => {
    const otherCity = resolveLocalSignCodes({
      state: "TX",
      city: "Dallas",
      signType: "channel-letters",
    });
    const otherState = resolveLocalSignCodes({
      state: "OK",
      city: "Fort Worth",
      signType: "channel-letters",
    });
    const noCity = resolveLocalSignCodes({
      state: "TX",
      address: "100 Main St, Fort Worth, TX",
      signType: "channel-letters",
    });
    for (const result of [otherCity, otherState, noCity])
      expect(result.scope).toBe("STATE_REFERENCE_ONLY");
    const normalized = resolveLocalSignCodes({
      state: "Texas",
      city: "  fort   worth  ",
      signType: "channel-letters",
    });
    expect(normalized.scope).toBe("MUNICIPAL_CONDITIONAL");
    expect(normalized.jurisdictionText).toBe("Fort Worth, TX");
  });

  it("shows Sandy, UT conditional three-field pylon rules from reviewed official sources", () => {
    const result = resolveLocalSignCodes({
      state: "UT",
      city: "Sandy",
      signType: "freeway-pylon",
    });
    expect(result.scope).toBe("MUNICIPAL_CONDITIONAL");
    expect(result.status).toBe("MUNICIPAL_REFERENCE");
    expect(result.jurisdictionText).toBe("Sandy, UT");
    expect(result.maxArea).toContain("200 sq ft");
    expect(result.permit).toContain("permit required");
    expect(result.height).toContain("25 ft");
    expect(result.reviewedAt).toBe("2026-11-30");
    expect(result.summary).toEqual({
      applicability:
        "Sandy I-15 pylon signs · Confirm frontage & classification",
      maxArea: {
        value: "Up to 200 sq ft",
        condition:
          "I-15 pylon formula: 100 + 1 sq ft per frontage ft over 100 ft",
      },
      permit: {
        value: "Permit required",
        condition: "Permanent signs; noncommercial opinion signs exempt",
      },
      height: {
        value: "25 ft",
        condition:
          "Measured from nearest freeway lane or frontage road, whichever is greater",
      },
    });
    expect(
      result.sources.some((source) =>
        source.url.includes("library.municode.com/ut/sandy"),
      ),
    ).toBe(true);
    expect(
      result.sources.some((source) => source.url === "https://sandy.utah.gov/signs"),
    ).toBe(true);
    expect(result.limitations.join(" ")).not.toMatch(/\$75/);
    expect(result.limitations.join(" ")).toMatch(
      /neither a permit approval|not a permit approval/,
    );
  });

  it("matches Sandy only by explicit Utah city and never by address text or Oregon", () => {
    const otherCity = resolveLocalSignCodes({
      state: "UT",
      city: "Ogden",
      signType: "pylon-sign",
    });
    const otherState = resolveLocalSignCodes({
      state: "OR",
      city: "Sandy",
      signType: "pylon-sign",
    });
    const noCity = resolveLocalSignCodes({
      state: "UT",
      address: "100 Main St, Sandy, UT",
      signType: "pylon-sign",
    });
    for (const result of [otherCity, otherState, noCity])
      expect(result.scope).toBe("STATE_REFERENCE_ONLY");
    const normalized = resolveLocalSignCodes({
      state: "Utah",
      city: "  sandy  ",
      signType: "pylon-sign",
    });
    expect(normalized.scope).toBe("MUNICIPAL_CONDITIONAL");
    expect(normalized.jurisdictionText).toBe("Sandy, UT");
  });
});

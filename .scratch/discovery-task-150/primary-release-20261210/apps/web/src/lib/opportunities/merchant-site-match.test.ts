import { describe, expect, it } from "vitest";

import type { MerchantPlace, MerchantSite } from "./merchant-contact-types";
import { matchMerchantPlace } from "./merchant-site-match";

const site: MerchantSite = {
  opportunityId: "opportunity-fixture",
  hints: ["New tenant fit-out for Juniper Coffee LLC"],
  streetAddress: "100 West Example Street, Suite 200",
  city: "Austin",
  state: "TX",
  postalCode: "78701",
};

function place(tags: Record<string, string> = {}, id = 1): MerchantPlace {
  return {
    type: "node",
    id,
    tags: {
      name: "Juniper Coffee",
      shop: "coffee",
      "addr:housenumber": "100",
      "addr:street": "W Example St",
      "addr:unit": "200",
      "addr:city": "Austin",
      "addr:postcode": "78701",
      website: "https://juniper.example/locations/austin",
      ...tags,
    },
  };
}

describe("matchMerchantPlace", () => {
  it("normalizes an ISO 3166-2 state code without relaxing the street or suite", () => {
    expect(matchMerchantPlace(site, [place({"addr:state":"US-TX"})]).state).toBe("MATCHED");
    expect(matchMerchantPlace(site, [place({"addr:state":"US-CA"})]).state).toBe("NOT_FOUND");
    expect(matchMerchantPlace(site, [place({"addr:state":"US-TX","addr:unit":"201"})]).state).toBe("NOT_FOUND");
  });
  it("matches a source project merchant with the same normalized house, street and suite", () => {
    expect(matchMerchantPlace(site, [place()])).toMatchObject({
      state: "MATCHED",
      merchantName: "Juniper Coffee",
      website: "https://juniper.example/locations/austin",
      place: { type: "node", id: 1 },
    });
  });

  it.each(
    [
      [],
      [""],
      ["Commercial project"],
      ["Interior remodel for a retail tenant"],
      ["Sign opportunity at 100 West Example Street, Suite 200"],
      ["Sign opportunity at 100 W. Example St."],
      ["Existing Juniper Coffee"],
      ["Former Juniper Coffee"],
      ["Previous tenant: Juniper Coffee"],
      ["Adjacent to Juniper Coffee"],
      ["Juniper Coffee (former tenant)"],
    ].map((hints) => ({ hints })),
  )(
    "keeps absent, generic or old/adjacent references unidentified: %j",
    ({ hints }) => {
      expect(matchMerchantPlace({ ...site, hints }, [place()])).toEqual({
        state: "IDENTITY_UNKNOWN",
      });
    },
  );

  it("recognizes an explicit source project name before its work description", () => {
    expect(
      matchMerchantPlace(
        { ...site, hints: ["Juniper Coffee - Tenant improvement"] },
        [place()],
      ).state,
    ).toBe("MATCHED");
  });

  it("does not use address and proximity alone to identify a different tenant", () => {
    expect(
      matchMerchantPlace({ ...site, latitude: 30.267, longitude: -97.743 }, [
        place({ name: "Alder Bakery" }),
      ]),
    ).toEqual({ state: "NOT_FOUND" });
  });

  it("does not treat an old_name tag as a current merchant alias", () => {
    expect(
      matchMerchantPlace(site, [
        place({ name: "Alder Bakery", old_name: "Juniper Coffee" }),
      ]),
    ).toEqual({ state: "NOT_FOUND" });
  });

  it.each<Record<string, string>>([
    { "addr:housenumber": "101" },
    { "addr:housenumber": "" },
    { "addr:street": "East Example Street" },
    { "addr:street": "" },
    { "addr:unit": "201" },
    { "addr:unit": "" },
    { "addr:city": "Dallas" },
    { "addr:postcode": "78702" },
    { "addr:state": "CA" },
  ])("rejects conflicting or incomplete physical location tags: %j", (tags) => {
    expect(matchMerchantPlace(site, [place(tags)])).toEqual({
      state: "NOT_FOUND",
    });
  });

  it("does not erase a unit's letters when they resemble a suite prefix", () => {
    expect(
      matchMerchantPlace({ ...site, streetAddress: "100 W Example St #AM" }, [
        place({ "addr:unit": "STEAM" }),
      ]),
    ).toEqual({ state: "NOT_FOUND" });
  });

  it("accepts optional missing city/ZIP tags and matching ZIP+4", () => {
    expect(
      matchMerchantPlace(site, [
        place({ "addr:city": "", "addr:postcode": "78701-1234" }),
      ]).state,
    ).toBe("MATCHED");
  });

  it("normalizes source # units and OSM suite labels without inventing a unit", () => {
    expect(
      matchMerchantPlace(
        { ...site, streetAddress: "100 W. Example St. #200" },
        [place({ "addr:unit": "Suite 200" })],
      ).state,
    ).toBe("MATCHED");
  });

  it.each<Record<string, string>>([
    { name: "Juniper", official_name: "Juniper Coffee, L.L.C." },
    { name: "Juniper", alt_name: "Juniper Cafe;Juniper Coffee" },
    { name: "Juniper Coffee Downtown", brand: "Juniper Coffee" },
  ])("accepts a compatible official name, alias or brand: %j", (tags) => {
    expect(matchMerchantPlace(site, [place(tags)]).state).toBe("MATCHED");
  });

  it("does not match a short name inside a longer different merchant identity", () => {
    expect(matchMerchantPlace(site, [place({ name: "Juniper" })])).toEqual({
      state: "NOT_FOUND",
    });
  });

  it("does not accept an unrelated branch name merely because a stale brand tag matches", () => {
    expect(
      matchMerchantPlace(site, [
        place({ name: "Alder Bakery", brand: "Juniper Coffee" }),
      ]),
    ).toEqual({ state: "NOT_FOUND" });
  });

  it("does not let generic category names become identity evidence", () => {
    expect(
      matchMerchantPlace(
        { ...site, hints: ["New commercial restaurant tenant"] },
        [place({ name: "Restaurant" })],
      ),
    ).toEqual({ state: "IDENTITY_UNKNOWN" });
  });

  it("matches punctuation, accents and legal suffixes without substring matching", () => {
    expect(
      matchMerchantPlace(
        { ...site, hints: ["New sign for L'Érable Café & Bakery LLC"] },
        [place({ name: "L'Erable Cafe and Bakery" })],
      ).state,
    ).toBe("MATCHED");
  });

  it("returns ambiguity for two distinct compatible tenant identities", () => {
    expect(
      matchMerchantPlace(
        { ...site, hints: ["Juniper Coffee", "Alder Bakery"] },
        [place(), place({ name: "Alder Bakery" }, 2)],
      ),
    ).toEqual({ state: "AMBIGUOUS" });
  });

  it("does not let an excluded prior-tenant hint compete with a clean new-tenant hint", () => {
    expect(
      matchMerchantPlace(
        { ...site, hints: ["Juniper Coffee", "Former Alder Bakery"] },
        [place(), place({ name: "Alder Bakery" }, 2)],
      ).merchantName,
    ).toBe("Juniper Coffee");
  });

  it("deduplicates identical node/way business representations", () => {
    expect(
      matchMerchantPlace(site, [place(), { ...place({}, 2), type: "way" }]),
    ).toMatchObject({ state: "MATCHED", merchantName: "Juniper Coffee" });
  });

  it("keeps same-brand branches ambiguous when the source omits their distinguishing units", () => {
    expect(
      matchMerchantPlace({ ...site, streetAddress: "100 W Example St" }, [
        place(),
        place({ "addr:unit": "201" }, 2),
      ]),
    ).toEqual({ state: "AMBIGUOUS" });
  });

  it.each<Record<string, string>>([
    { shop: "vacant" },
    { shop: "closed" },
    { disused: "yes" },
    { abandoned: "yes" },
    { "disused:shop": "coffee", shop: "" },
    { "closed:shop": "coffee", shop: "" },
  ])("rejects a closed/disused business: %j", (tags) => {
    expect(matchMerchantPlace(site, [place(tags)])).toEqual({
      state: "NOT_FOUND",
    });
  });

  it("uses contact:website when a location website is absent", () => {
    expect(
      matchMerchantPlace(site, [
        place({ website: "", "contact:website": "https://juniper.example/" }),
      ]).website,
    ).toBe("https://juniper.example/");
  });

  it.each([
    "http://juniper.example/",
    "javascript:alert(1)",
    "https://user:secret@juniper.example/",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://10.0.0.1/",
    "https://localhost/",
    "https://merchant.local/",
    "https://merchant.example:8443/",
    "https://juniper.example/\ncontact",
  ])(
    "keeps the business match but omits unsupported/unsafe website %s",
    (website) => {
      const result = matchMerchantPlace(site, [place({ website })]);
      expect(result.state).toBe("MATCHED");
      expect(result.website).toBeUndefined();
    },
  );

  it("does not substitute a brand or operator homepage for a location website", () => {
    const result = matchMerchantPlace(site, [
      place({
        website: "",
        "brand:website": "https://brand.example/",
        "operator:website": "https://operator.example/",
      }),
    ]);
    expect(result.state).toBe("MATCHED");
    expect(result.website).toBeUndefined();
  });

  it("keeps conflicting websites for otherwise duplicate businesses ambiguous", () => {
    expect(
      matchMerchantPlace(site, [
        place(),
        place({ website: "https://different.example/" }, 2),
      ]),
    ).toEqual({ state: "AMBIGUOUS" });
  });
});

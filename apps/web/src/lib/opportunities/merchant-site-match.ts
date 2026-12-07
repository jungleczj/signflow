import type {
  MerchantMatch,
  MerchantPlace,
  MerchantSite,
} from "./merchant-contact-types";

export function matchMerchantPlace(
  site: MerchantSite,
  places: readonly MerchantPlace[],
): MerchantMatch {
  // Source descriptions can mention a prior occupant or neighbouring merchant.
  // Those references cannot establish the tenant buying the new sign.
  const hints = site.hints.filter(
    (hint) =>
      !/\b(existing|former|formerly|previous|previously|adjacent|neighboring|neighbouring)\b/i.test(
        hint,
      ) && usefulHint(hint, site),
  );
  if (!hints.length) return { state: "IDENTITY_UNKNOWN" };

  const address = readAddress(site.streetAddress);
  if (!address) return { state: "NOT_FOUND" };
  const matches = places.flatMap((place) => {
    if (inactive(place.tags) || !sameAddress(address, site, place.tags))
      return [];
    const names = placeNames(place.tags);
    if (!names.some((name) => hints.some((hint) => namedInHint(name, hint))))
      return [];
    const merchantName =
      place.tags.name?.trim() ||
      place.tags.official_name?.trim() ||
      place.tags.brand?.trim();
    if (!merchantName) return [];
    const website =
      safeWebsite(place.tags.website) ??
      safeWebsite(place.tags["contact:website"]);
    return [{ place, merchantName, website }];
  });
  if (!matches.length) return { state: "NOT_FOUND" };
  const identities = new Set(
    matches.map(
      (match) =>
        `${normalizeName(match.merchantName)}|${unit(match.place.tags["addr:unit"] ?? "")}`,
    ),
  );
  const websites = new Set(
    matches.flatMap((match) => (match.website ? [match.website] : [])),
  );
  if (identities.size > 1 || websites.size > 1) return { state: "AMBIGUOUS" };
  // Node/way duplicates of the same tenant are one identity; prefer a record
  // with a usable location URL, independently of the source's array order.
  const selected = [...matches].sort(
    (left, right) =>
      Number(Boolean(right.website)) - Number(Boolean(left.website)) ||
      left.place.type.localeCompare(right.place.type) ||
      left.place.id - right.place.id,
  )[0]!;
  return {
    state: "MATCHED",
    place: selected.place,
    merchantName: selected.merchantName,
    ...(selected.website ? { website: selected.website } : {}),
  };
}

const genericWords = new Set(
  "a an the and for of at to in on with new proposed commercial project opportunity sign signs signage permit tenant improvement interior exterior remodel renovation construction install installation replace replacement repair retail restaurant shop store business company building shell finish out fit buildout wall channel letters illuminated electrical mechanical plumbing hvac demolition office suite ste unit street st road rd avenue ave boulevard blvd drive dr north south east west n s e w texas tx austin".split(
    " ",
  ),
);
const workBoundary = new Set(
  "new proposed project for at on with and including sign signs signage permit tenant interior exterior remodel renovation construction install installation replacement repair wall channel letters illuminated phase".split(
    " ",
  ),
);

function words(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeName(value: string): string {
  return words(value)
    .replace(
      /(?:\s+(?:llc|l l c|inc|incorporated|corp|corporation|ltd|limited))+$/g,
      "",
    )
    .trim();
}

function usefulName(value: string): boolean {
  return normalizeName(value)
    .split(" ")
    .some((word) => /[a-z]/.test(word) && !genericWords.has(word));
}

function usefulHint(hint: string, site: MerchantSite): boolean {
  const address = readAddress(site.streetAddress);
  const normalized = street(normalizeName(hint)).replace(
    address ? `${address.house} ${address.street}` : words(site.streetAddress),
    "",
  );
  const locationWords = new Set(words(`${site.city} ${site.state}`).split(" "));
  return normalized
    .split(" ")
    .some(
      (word) =>
        /[a-z]/.test(word) &&
        !genericWords.has(word) &&
        !locationWords.has(word),
    );
}

function namedInHint(name: string, hint: string): boolean {
  const normalized = normalizeName(name);
  if (!normalized || !usefulName(normalized)) return false;
  // Work narratives may wrap a complete business name. Requiring meaningful
  // boundaries avoids "Juniper" matching a different "Juniper Coffee" tenant.
  return hint.split(/[;,:\n]|\s[-–—|]\s/).some((part) => {
    const text = normalizeName(part);
    if (text === normalized) return true;
    const tokens = text.split(" ");
    const nameTokens = normalized.split(" ");
    return tokens.some((_, index) => {
      if (
        tokens.slice(index, index + nameTokens.length).join(" ") !== normalized
      )
        return false;
      const before = tokens[index - 1];
      const after = tokens[index + nameTokens.length];
      return (
        (!before || workBoundary.has(before)) &&
        (!after || workBoundary.has(after))
      );
    });
  });
}

function placeNames(tags: Readonly<Record<string, string>>): string[] {
  const names = [
    tags.name,
    tags.official_name,
    ...(tags.alt_name?.split(";") ?? []),
  ].filter((name): name is string => Boolean(name?.trim()));
  const brand = tags.brand?.trim();
  // A stale brand tag must not override a clearly unrelated current name.
  if (
    brand &&
    (!names.length ||
      names.some((name) => {
        const current = ` ${normalizeName(name)} `;
        const branded = ` ${normalizeName(brand)} `;
        return current.includes(branded) || branded.includes(current);
      }))
  )
    names.push(brand);
  return names;
}

function inactive(tags: Readonly<Record<string, string>>): boolean {
  return (
    [tags.shop, tags.amenity, tags.office].some((value) =>
      /^(vacant|closed|disused|abandoned|no)$/i.test(value ?? ""),
    ) ||
    [tags.disused, tags.abandoned, tags.closed].some((value) =>
      /^(yes|true|1)$/i.test(value ?? ""),
    ) ||
    Object.keys(tags).some((key) =>
      /^(?:disused|abandoned|closed|demolished):(?:shop|amenity|office)$/.test(
        key,
      ),
    )
  );
}

const streetWords: Readonly<Record<string, string>> = {
  street: "st",
  road: "rd",
  avenue: "ave",
  boulevard: "blvd",
  drive: "dr",
  lane: "ln",
  court: "ct",
  highway: "hwy",
  parkway: "pkwy",
  circle: "cir",
  trail: "trl",
  place: "pl",
  terrace: "ter",
  expressway: "expy",
  north: "n",
  south: "s",
  east: "e",
  west: "w",
  northeast: "ne",
  northwest: "nw",
  southeast: "se",
  southwest: "sw",
};

function street(value: string): string {
  return words(value)
    .split(" ")
    .map((word) => streetWords[word] ?? word)
    .join(" ");
}

function unit(value: string): string {
  return words(value)
    .replace(/^(?:suite|ste|unit|apt)\b\s*/, "")
    .replace(/\s/g, "");
}

function readAddress(value: string) {
  const unitMatch =
    /(?:\b(?:suite|ste|unit|apt)\.?\s*|#\s*)([a-z0-9-]+)\s*$/i.exec(value);
  const withoutUnit = unitMatch ? value.slice(0, unitMatch.index) : value;
  const address = /^\s*(\d+[a-z]?(?:-\d+[a-z]?)?)\s+(.+?)\s*[,\s]*$/i.exec(
    withoutUnit,
  );
  if (!address) return null;
  return {
    house: words(address[1]!),
    street: street(address[2]!),
    unit: unit(unitMatch?.[1] ?? ""),
  };
}

function sameAddress(
  address: NonNullable<ReturnType<typeof readAddress>>,
  site: MerchantSite,
  tags: Readonly<Record<string, string>>,
): boolean {
  return (
    address.house === words(tags["addr:housenumber"] ?? "") &&
    address.street === street(tags["addr:street"] ?? "") &&
    (!address.unit || address.unit === unit(tags["addr:unit"] ?? "")) &&
    (!tags["addr:city"] ||
      !site.city ||
      words(tags["addr:city"]) === words(site.city)) &&
    (!tags["addr:state"] ||
      !site.state ||
      words(tags["addr:state"]).replace(/^us\s+/, "").replace(/^texas$/, "tx") ===
        words(site.state).replace(/^us\s+/, "").replace(/^texas$/, "tx")) &&
    (!tags["addr:postcode"] ||
      !site.postalCode ||
      tags["addr:postcode"].slice(0, 5) === site.postalCode.slice(0, 5))
  );
}

function safeWebsite(value: string | undefined): string | undefined {
  if (!value || value.length > 2048 || /[\u0000-\u0020\u007f\\]/.test(value))
    return undefined;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(
        url.hostname,
      ) ||
      /(?:^|\.)(?:localhost|local|localdomain|internal|lan|home|corp|test)$/i.test(
        url.hostname,
      )
    )
      return undefined;
    // This is only syntax screening. The network adapter must resolve and pin
    // a public destination IP before fetching, including on every redirect.
    return url.href;
  } catch {
    return undefined;
  }
}

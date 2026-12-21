// .scratch/discovery-contacts-rollout/check-merchant-live.ts
import { writeFile } from "node:fs/promises";

// apps/web/src/lib/opportunities/merchant-contact-service.ts
import { createHash } from "node:crypto";

// apps/web/src/lib/opportunities/merchant-site-match.ts
function matchMerchantPlace(site, places) {
  const hints = site.hints.filter(
    (hint) => !/\b(existing|former|formerly|previous|previously|adjacent|neighboring|neighbouring)\b/i.test(
      hint
    ) && usefulHint(hint, site)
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
    const merchantName = place.tags.name?.trim() || place.tags.official_name?.trim() || place.tags.brand?.trim();
    if (!merchantName) return [];
    const website = safeWebsite(place.tags.website) ?? safeWebsite(place.tags["contact:website"]);
    return [{ place, merchantName, website }];
  });
  if (!matches.length) return { state: "NOT_FOUND" };
  const identities = new Set(
    matches.map(
      (match) => `${normalizeName(match.merchantName)}|${unit(match.place.tags["addr:unit"] ?? "")}`
    )
  );
  const websites = new Set(
    matches.flatMap((match) => match.website ? [match.website] : [])
  );
  if (identities.size > 1 || websites.size > 1) return { state: "AMBIGUOUS" };
  const selected = [...matches].sort(
    (left, right) => Number(Boolean(right.website)) - Number(Boolean(left.website)) || left.place.type.localeCompare(right.place.type) || left.place.id - right.place.id
  )[0];
  return {
    state: "MATCHED",
    place: selected.place,
    merchantName: selected.merchantName,
    ...selected.website ? { website: selected.website } : {}
  };
}
var genericWords = new Set(
  "a an the and for of at to in on with new proposed commercial project opportunity sign signs signage permit tenant improvement interior exterior remodel renovation construction install installation replace replacement repair retail restaurant shop store business company building shell finish out fit buildout wall channel letters illuminated electrical mechanical plumbing hvac demolition office suite ste unit street st road rd avenue ave boulevard blvd drive dr north south east west n s e w texas tx austin".split(
    " "
  )
);
var workBoundary = new Set(
  "new proposed project for at on with and including sign signs signage permit tenant interior exterior remodel renovation construction install installation replacement repair wall channel letters illuminated phase".split(
    " "
  )
);
function words(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function normalizeName(value) {
  return words(value).replace(
    /(?:\s+(?:llc|l l c|inc|incorporated|corp|corporation|ltd|limited))+$/g,
    ""
  ).trim();
}
function usefulName(value) {
  return normalizeName(value).split(" ").some((word) => /[a-z]/.test(word) && !genericWords.has(word));
}
function usefulHint(hint, site) {
  const address = readAddress(site.streetAddress);
  const normalized = street(normalizeName(hint)).replace(
    address ? `${address.house} ${address.street}` : words(site.streetAddress),
    ""
  );
  const locationWords = new Set(words(`${site.city} ${site.state}`).split(" "));
  return normalized.split(" ").some(
    (word) => /[a-z]/.test(word) && !genericWords.has(word) && !locationWords.has(word)
  );
}
function namedInHint(name, hint) {
  const normalized = normalizeName(name);
  if (!normalized || !usefulName(normalized)) return false;
  return hint.split(/[;,:\n]|\s[-–—|]\s/).some((part) => {
    const text2 = normalizeName(part);
    if (text2 === normalized) return true;
    const tokens = text2.split(" ");
    const nameTokens = normalized.split(" ");
    return tokens.some((_, index) => {
      if (tokens.slice(index, index + nameTokens.length).join(" ") !== normalized)
        return false;
      const before = tokens[index - 1];
      const after = tokens[index + nameTokens.length];
      return (!before || workBoundary.has(before)) && (!after || workBoundary.has(after));
    });
  });
}
function placeNames(tags) {
  const names = [
    tags.name,
    tags.official_name,
    ...tags.alt_name?.split(";") ?? []
  ].filter((name) => Boolean(name?.trim()));
  const brand = tags.brand?.trim();
  if (brand && (!names.length || names.some((name) => {
    const current = ` ${normalizeName(name)} `;
    const branded = ` ${normalizeName(brand)} `;
    return current.includes(branded) || branded.includes(current);
  })))
    names.push(brand);
  return names;
}
function inactive(tags) {
  return [tags.shop, tags.amenity, tags.office].some(
    (value) => /^(vacant|closed|disused|abandoned|no)$/i.test(value ?? "")
  ) || [tags.disused, tags.abandoned, tags.closed].some(
    (value) => /^(yes|true|1)$/i.test(value ?? "")
  ) || Object.keys(tags).some(
    (key) => /^(?:disused|abandoned|closed|demolished):(?:shop|amenity|office)$/.test(
      key
    )
  );
}
var streetWords = {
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
  southwest: "sw"
};
function street(value) {
  return words(value).split(" ").map((word) => streetWords[word] ?? word).join(" ");
}
function unit(value) {
  return words(value).replace(/^(?:suite|ste|unit|apt)\b\s*/, "").replace(/\s/g, "");
}
function readAddress(value) {
  const unitMatch = /(?:\b(?:suite|ste|unit|apt)\.?\s*|#\s*)([a-z0-9-]+)\s*$/i.exec(value);
  const withoutUnit = unitMatch ? value.slice(0, unitMatch.index) : value;
  const address = /^\s*(\d+[a-z]?(?:-\d+[a-z]?)?)\s+(.+?)\s*[,\s]*$/i.exec(
    withoutUnit
  );
  if (!address) return null;
  return {
    house: words(address[1]),
    street: street(address[2]),
    unit: unit(unitMatch?.[1] ?? "")
  };
}
function sameAddress(address, site, tags) {
  return address.house === words(tags["addr:housenumber"] ?? "") && address.street === street(tags["addr:street"] ?? "") && (!address.unit || address.unit === unit(tags["addr:unit"] ?? "")) && (!tags["addr:city"] || !site.city || words(tags["addr:city"]) === words(site.city)) && (!tags["addr:state"] || !site.state || words(tags["addr:state"]).replace(/^texas$/, "tx") === words(site.state).replace(/^texas$/, "tx")) && (!tags["addr:postcode"] || !site.postalCode || tags["addr:postcode"].slice(0, 5) === site.postalCode.slice(0, 5));
}
function safeWebsite(value) {
  if (!value || value.length > 2048 || /[\u0000-\u0020\u007f\\]/.test(value))
    return void 0;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(
      url.hostname
    ) || /(?:^|\.)(?:localhost|local|localdomain|internal|lan|home|corp|test)$/i.test(
      url.hostname
    ))
      return void 0;
    return url.href;
  } catch {
    return void 0;
  }
}

// apps/web/src/lib/opportunities/merchant-website-evidence.ts
var MAX_HTML = 512e3;
var MAX_NODES = 6e3;
var MAX_DEPTH = 32;
var ORGANIZATION_TYPES = /* @__PURE__ */ new Set([
  "Organization",
  "Corporation",
  "LocalBusiness",
  "MedicalOrganization",
  "Airline",
  "EducationalOrganization",
  "PerformingGroup",
  "SportsOrganization",
  "AnimalShelter",
  "AutomotiveBusiness",
  "AutoBodyShop",
  "AutoDealer",
  "AutoPartsStore",
  "AutoRepair",
  "AutoRental",
  "AutoWash",
  "GasStation",
  "MotorcycleDealer",
  "MotorcycleRepair",
  "ChildCare",
  "Dentist",
  "DryCleaningOrLaundry",
  "EmergencyService",
  "EmploymentAgency",
  "EntertainmentBusiness",
  "AmusementPark",
  "ArtGallery",
  "Casino",
  "ComedyClub",
  "MovieTheater",
  "NightClub",
  "FinancialService",
  "AccountingService",
  "BankOrCreditUnion",
  "InsuranceAgency",
  "FoodEstablishment",
  "Bakery",
  "BarOrPub",
  "Brewery",
  "CafeOrCoffeeShop",
  "FastFoodRestaurant",
  "IceCreamShop",
  "Restaurant",
  "Winery",
  "GovernmentOffice",
  "HealthAndBeautyBusiness",
  "BeautySalon",
  "DaySpa",
  "HairSalon",
  "HealthClub",
  "NailSalon",
  "TattooParlor",
  "HomeAndConstructionBusiness",
  "Electrician",
  "GeneralContractor",
  "HVACBusiness",
  "HousePainter",
  "Locksmith",
  "MovingCompany",
  "Plumber",
  "RoofingContractor",
  "InternetCafe",
  "LegalService",
  "Library",
  "LodgingBusiness",
  "Hotel",
  "Motel",
  "MedicalBusiness",
  "MedicalClinic",
  "Optician",
  "Pharmacy",
  "Physician",
  "VeterinaryCare",
  "ProfessionalService",
  "RadioStation",
  "RealEstateAgent",
  "RecyclingCenter",
  "SelfStorage",
  "ShoppingCenter",
  "SportsActivityLocation",
  "ExerciseGym",
  "GolfCourse",
  "Store",
  "BikeStore",
  "BookStore",
  "ClothingStore",
  "ComputerStore",
  "ConvenienceStore",
  "DepartmentStore",
  "ElectronicsStore",
  "Florist",
  "FurnitureStore",
  "GardenStore",
  "GroceryStore",
  "HardwareStore",
  "HobbyShop",
  "HomeGoodsStore",
  "JewelryStore",
  "LiquorStore",
  "MensClothingStore",
  "MobilePhoneStore",
  "MusicStore",
  "OfficeEquipmentStore",
  "OutletStore",
  "PawnShop",
  "PetStore",
  "ShoeStore",
  "SportingGoodsStore",
  "TireShop",
  "ToyStore",
  "WholesaleStore",
  "TravelAgency",
  "TelevisionStation",
  "TouristInformationCenter"
]);
var empty = () => ({
  identityMatches: false,
  businessName: null,
  phone: null,
  email: null,
  people: [],
  links: []
});
var record = (value) => value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
var list = (value) => Array.isArray(value) ? value : [value];
var str = (value, limit2 = 250) => typeof value === "string" && value.trim() && value.length <= limit2 && !/[\u0000-\u001f]/.test(value) ? value.trim() : null;
function decode(value) {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|amp|quot|apos|nbsp|lt|gt);/gi,
    (raw, entity) => {
      const named = {
        amp: "&",
        quot: '"',
        apos: "'",
        nbsp: " ",
        lt: "<",
        gt: ">"
      };
      const key = entity.toLowerCase();
      if (!key.startsWith("#")) return named[key] ?? raw;
      const code = Number.parseInt(
        key.startsWith("#x") ? key.slice(2) : key.slice(1),
        key.startsWith("#x") ? 16 : 10
      );
      return code >= 32 && code <= 1114111 && !(code >= 55296 && code <= 57343) ? String.fromCodePoint(code) : " ";
    }
  );
}
var words2 = (value) => decode(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
var nameKey = (value) => words2(value).replace(/\b(?:LLC|INCORPORATED|INC|CORPORATION|CORP|LTD|LIMITED)\b/g, "").replace(/\s+/g, " ").trim();
function streetKey(value, city) {
  let line = value.split(/[\r\n]/)[0] ?? "";
  line = line.replace(/^\s*(?:address|visit us at)\s*:?\s*/i, "");
  const cityKey = words2(city);
  let normalized = words2(line.replace(/#/g, " UNIT "));
  if (cityKey) normalized = normalized.split(` ${cityKey}`)[0] ?? normalized;
  normalized = normalized.replace(/\s+[A-Z]{2}\s+\d{5}(?:\s+\d{4})?$/, "");
  const substitutions = {
    STREET: "ST",
    ROAD: "RD",
    AVENUE: "AVE",
    BOULEVARD: "BLVD",
    DRIVE: "DR",
    LANE: "LN",
    COURT: "CT",
    HIGHWAY: "HWY",
    PARKWAY: "PKWY",
    PLACE: "PL",
    TERRACE: "TER",
    NORTH: "N",
    SOUTH: "S",
    EAST: "E",
    WEST: "W",
    NORTHEAST: "NE",
    NORTHWEST: "NW",
    SOUTHEAST: "SE",
    SOUTHWEST: "SW",
    SUITE: "UNIT",
    STE: "UNIT",
    APARTMENT: "UNIT",
    APT: "UNIT"
  };
  return normalized.replace(/\b[A-Z]+\b/g, (word) => substitutions[word] ?? word).replace(/\s+/g, " ").trim();
}
function addressMatches(value, expected) {
  const address = record(value);
  const rawStreet = address ? address.streetAddress : value;
  const street2 = typeof rawStreet === "string" && rawStreet.length <= 350 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(rawStreet) ? rawStreet.trim() : null;
  if (!street2 || !/^\d/.test(expected.streetAddress.trim())) return false;
  if (streetKey(street2, expected.city) !== streetKey(expected.streetAddress, expected.city))
    return false;
  const city = address ? str(address.addressLocality) : null;
  const postal = address ? str(address.postalCode) : street2.match(/\b[A-Z]{2}\s+(\d{5})(?:-\d{4})?\b/i)?.[1];
  if (city && expected.city && words2(city) !== words2(expected.city))
    return false;
  if (postal && expected.postalCode && postal.slice(0, 5) !== expected.postalCode.slice(0, 5))
    return false;
  return true;
}
function attributes(source) {
  const result2 = /* @__PURE__ */ Object.create(null);
  for (const match of source.matchAll(
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g
  )) {
    const key = match[1]?.toLowerCase();
    if (key && !Object.hasOwn(result2, key))
      result2[key] = decode(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return result2;
}
function markup(html) {
  const roots = [];
  let scriptCount = 0;
  const activeHtml = html.replace(/<!--[\s\S]*?-->/g, " ").replace(/<(template|noscript|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const withoutScripts = activeHtml.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
    (_whole, attrs, text2) => {
      if (++scriptCount > 32 || text2.length > 128e3 || attributes(attrs).type?.toLowerCase() !== "application/ld+json")
        return " ";
      try {
        const pending = [
          { value: JSON.parse(text2), depth: 0, excluded: false }
        ];
        let count = 0;
        const parsed = [];
        while (pending.length) {
          const item = pending.pop();
          if (++count > MAX_NODES || item.depth > 16) return " ";
          if (Array.isArray(item.value)) {
            for (const value of item.value)
              pending.push({ ...item, value, depth: item.depth + 1 });
          } else {
            const object = record(item.value);
            if (!object) continue;
            if (!item.excluded) parsed.push(object);
            for (const [key, value] of Object.entries(object)) {
              if (typeof value === "object" && value !== null)
                pending.push({
                  value,
                  depth: item.depth + 1,
                  excluded: item.excluded || /^(?:author|itemReviewed|review|citation|mentions|about)$/i.test(
                    key
                  )
                });
            }
          }
        }
        roots.push(...parsed.reverse());
      } catch {
      }
      return " ";
    }
  );
  const root = {
    tag: "root",
    attrs: {},
    parent: null,
    parts: [],
    hidden: false
  };
  const stack = [root];
  const nodes = [];
  const tokens = withoutScripts.matchAll(
    /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+|</g
  );
  for (const token of tokens) {
    const raw = token[0];
    if (raw.startsWith("<!--")) continue;
    const closing = raw.match(/^<\/([a-zA-Z0-9:-]+)/);
    if (closing) {
      let index = stack.length - 1;
      while (index > 0 && stack[index].tag !== closing[1]?.toLowerCase())
        index -= 1;
      if (index > 0) stack.length = index;
      continue;
    }
    const opening = raw.match(/^<([a-zA-Z0-9:-]+)([\s\S]*?)\/?\s*>$/);
    const parent = stack[stack.length - 1];
    if (!opening) {
      parent.parts.push(decode(raw));
      continue;
    }
    if (nodes.length >= MAX_NODES || stack.length >= MAX_DEPTH)
      return { nodes: [], roots: [] };
    const tag = opening[1].toLowerCase();
    if (tag === "br") {
      parent.parts.push("\n");
      continue;
    }
    const attrs = attributes(opening[2]);
    const node = {
      tag,
      attrs,
      parent,
      parts: [],
      hidden: parent.hidden || /^(?:script|style|template|noscript|iframe|svg|head|title)$/.test(
        tag
      ) || Object.hasOwn(attrs, "hidden") || attrs["aria-hidden"] === "true" || /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(
        attrs.style ?? ""
      )
    };
    parent.parts.push(node);
    nodes.push(node);
    if (!/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(
      tag
    ) && !raw.endsWith("/>"))
      stack.push(node);
  }
  return { nodes, roots };
}
function validPage(pageUrl) {
  try {
    const url = new URL(pageUrl);
    return url.protocol === "https:" && !url.username && !url.password && !url.port ? url : null;
  } catch {
    return null;
  }
}
function email(value) {
  const text2 = str(value);
  if (!text2) return null;
  const normalized = text2.replace(/^mailto:/i, "").trim();
  return /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,63}$/i.test(
    normalized
  ) && !/^(?:firstname|lastname|yourname|name|example)@/i.test(normalized) ? normalized : null;
}
function phone(value) {
  const text2 = str(value, 80)?.replace(/^tel:/i, "").trim();
  if (!text2 || !/^\+?[\d\s().-]+(?:\s*(?:ext\.?|x)\s*\d{1,6})?$/i.test(text2))
    return null;
  const number = text2.split(/\s*(?:ext\.?|x)\s*/i)[0].replace(/\D/g, "");
  return number.length >= 10 && number.length <= 15 && !/^0+$/.test(number) ? text2 : null;
}
var phoneKey = (value) => value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
function organization(object) {
  return list(object["@type"]).some(
    (type) => typeof type === "string" && ORGANIZATION_TYPES.has(type.replace(/^https?:\/\/schema.org\//, ""))
  );
}
function inspectMerchantWebsite(html, pageUrl, expected) {
  const base = validPage(pageUrl);
  if (!base || html.length > MAX_HTML || !nameKey(expected.merchantName) || !expected.streetAddress.trim())
    return empty();
  const { nodes, roots } = markup(html);
  const texts = /* @__PURE__ */ new Map();
  const textOf = (node) => {
    if (node.hidden) return "";
    const cached = texts.get(node);
    if (cached !== void 0) return cached;
    const value = node.parts.map((part) => typeof part === "string" ? part : textOf(part)).join(" ");
    texts.set(node, value);
    return value;
  };
  const id = (value) => {
    const raw = str(value, 500);
    if (!raw) return null;
    try {
      return new URL(raw, base).href;
    } catch {
      return null;
    }
  };
  const byId = /* @__PURE__ */ new Map();
  for (const object of roots) {
    const key = id(object["@id"]);
    if (key && Object.keys(object).length > 1)
      byId.set(key, byId.has(key) ? null : object);
  }
  const resolve = (value) => {
    const object = record(value);
    if (!object) return null;
    return Object.keys(object).length === 1 && Object.hasOwn(object, "@id") ? byId.get(id(object["@id"]) ?? "") ?? null : object;
  };
  const matchingName = (value) => list(value).some(
    (name) => typeof name === "string" && nameKey(name) === nameKey(expected.merchantName)
  );
  const orgs = roots.filter((object) => {
    if (!organization(object) || !(matchingName(object.name) || matchingName(object.alternateName)))
      return false;
    if (!list(object.address).some(
      (address) => addressMatches(resolve(address) ?? address, expected)
    ))
      return false;
    if (object.url && !list(object.url).some(
      (url) => validPage(String(url))?.origin === base.origin
    ))
      return false;
    return true;
  });
  const visible = nodes.filter((node) => !node.hidden);
  const heading = visible.find(
    (node) => /^(?:h1|h2)$/.test(node.tag) && matchingName(textOf(node).trim())
  );
  const visibleAddress = visible.some(
    (node) => /^(?:address|p|span|li)$/.test(node.tag) && textOf(node).length <= 350 && addressMatches(textOf(node).trim(), expected)
  );
  const identityMatches = orgs.length > 0 || Boolean(heading && visibleAddress);
  const links = [];
  for (const node of visible) {
    if (node.tag !== "a" || !node.attrs.href || !textOf(node).trim() || Object.hasOwn(node.attrs, "download"))
      continue;
    try {
      const url = new URL(node.attrs.href, base);
      const path = decodeURIComponent(url.pathname);
      const navigationPath = path.replace(/\.(?:html?|php|aspx?)$/i, "");
      if (url.protocol !== "https:" || url.origin !== base.origin || url.username || url.password || url.search || !/(?:^|\/)(?:contact(?:-us)?|about(?:-us)?|our-team|team|leadership|company)(?:\/|$)/i.test(
        navigationPath
      ) || /(?:login|sign.?in|auth|account|logout|download)/i.test(path) || /\.[a-z0-9]{1,8}$/i.test(navigationPath))
        continue;
      url.hash = "";
      if (url.href !== base.href && !links.includes(url.href))
        links.push(url.href);
      if (links.length === 2) break;
    } catch {
    }
  }
  if (!identityMatches) return { ...empty(), links };
  const businessName = str(orgs[0]?.name) ?? str(orgs[0]?.alternateName) ?? (heading ? textOf(heading).trim() : expected.merchantName);
  let businessPhone = null;
  let businessEmail = null;
  const organizationPhones = /* @__PURE__ */ new Set();
  const organizationEmails = /* @__PURE__ */ new Set();
  const businessChannels = (object) => {
    for (const value of list(object.telephone)) {
      const number = phone(value);
      if (number) {
        businessPhone ??= number;
        organizationPhones.add(phoneKey(number));
      }
    }
    for (const value of list(object.email)) {
      const mailbox = email(value);
      if (mailbox) {
        businessEmail ??= mailbox;
        organizationEmails.add(mailbox.toLowerCase());
      }
    }
  };
  for (const object of orgs) {
    businessChannels(object);
    for (const point of list(object.contactPoint)) {
      const contact = resolve(point);
      if (contact) businessChannels(contact);
    }
  }
  const safeBusinessContext = (node) => {
    for (let current = node; current; current = current.parent) {
      if (/^(?:author|person)$/i.test(current.attrs.itemprop ?? "") || /\/Person\b/.test(current.attrs.itemtype ?? "") || /(?:^|\s)author(?:\s|$)/i.test(current.attrs.rel ?? "") || /(?:^|[\s_-])(?:author|byline|photographer)(?:[\s_-]|$)/i.test(
        current.attrs.class ?? ""
      ) || current.tag === "article" && /(?:^|\s)(?:by\s+|author\b)/i.test(textOf(current)))
        return false;
    }
    return true;
  };
  for (const node of [
    ...visible.filter((element) => element.tag === "a"),
    ...visible.filter((element) => element.tag !== "a")
  ]) {
    if (!safeBusinessContext(node)) continue;
    const text2 = textOf(node).trim();
    if (node.tag === "a" && text2) {
      if (/^tel:/i.test(node.attrs.href ?? ""))
        businessPhone ??= phone(node.attrs.href);
      if (/^mailto:/i.test(node.attrs.href ?? ""))
        businessEmail ??= email(node.attrs.href);
    }
    if (!/^(?:p|address|span|li)$/.test(node.tag) || text2.length > 350 || /\b(?:pattern|example email|your email|placeholder)\b/i.test(text2))
      continue;
    const published = text2.replace(/\s*[\[(]at[\])]\s*/gi, "@").replace(/\s*[\[(]dot[\])]\s*/gi, ".");
    businessEmail ??= email(
      published.match(
        /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,63}/i
      )?.[0]
    );
    businessPhone ??= phone(
      text2.match(
        /(?:\+?\d|\(\d)[\d ().-]{8,24}\d(?:\s*(?:ext\.?|x)\s*\d{1,6})?/i
      )?.[0]
    );
  }
  if (businessPhone) organizationPhones.add(phoneKey(businessPhone));
  if (businessEmail) organizationEmails.add(businessEmail.toLowerCase());
  const ownOrg = (value) => list(value).some((entry) => {
    const object = resolve(entry);
    return Boolean(
      object && (orgs.includes(object) || matchingName(object.name) && (!object.address || list(object.address).some(
        (address) => addressMatches(resolve(address) ?? address, expected)
      )))
    );
  });
  const linked = /* @__PURE__ */ new Set();
  for (const object of orgs)
    for (const field of ["employee", "employees", "member", "members"]) {
      for (const entry of list(object[field])) {
        const person = resolve(entry);
        if (person) linked.add(person);
      }
    }
  const people = [];
  for (const object of roots) {
    if (!list(object["@type"]).some(
      (type) => typeof type === "string" && /^(?:https?:\/\/schema.org\/)?Person$/.test(type)
    ))
      continue;
    const name = str(object.name, 120);
    const role = str(object.jobTitle, 120);
    if (!name || !role || object.deathDate || /\b(?:deceased|in memoriam|passed away|died)\b/i.test(
      typeof object.description === "string" ? object.description : ""
    ) || /\b(?:former|retired|late|deceased|memoriam|photographer|author|journalist)\b/i.test(
      role
    ) || /\b(?:software|web|application)\s+development\b/i.test(role) || !/\b(?:owner|co[ -]?founder|founder|operator|operations|procurement|purchasing|facilities|president|ceo|chief executive|(?:director|head|manager|vp|president)\s+(?:of\s+)?development|(?:business|real estate)\s+development)\b/i.test(
      role
    ) || object.worksFor && !ownOrg(object.worksFor) || !linked.has(object) && !ownOrg(object.worksFor) && !ownOrg(object.memberOf))
      continue;
    const ownPhone = phone(object.telephone);
    const ownEmail = email(object.email);
    const candidate = {
      name,
      role,
      phone: ownPhone && !organizationPhones.has(phoneKey(ownPhone)) ? ownPhone : null,
      email: ownEmail && !organizationEmails.has(ownEmail.toLowerCase()) ? ownEmail : null
    };
    if (!people.some((person) => person.name === name && person.role === role))
      people.push(candidate);
    if (people.length === 8) break;
  }
  return {
    identityMatches,
    businessName,
    phone: businessPhone,
    email: businessEmail,
    people,
    links
  };
}

// apps/web/src/lib/opportunities/merchant-contact-service.ts
var sources = [
  {
    key: "austin.sign_banner_permits",
    origin: "https://data.austintexas.gov",
    dataset: "8wgz-z8nv",
    id: "permit_id",
    fields: [
      "permit_id",
      "permit_location_name",
      "permit_description",
      "city",
      "state",
      "zip_code",
      "latitude",
      "longitude"
    ]
  },
  {
    key: "austin.construction_permits.commercial",
    origin: "https://data.austintexas.gov",
    dataset: "3syk-w9eu",
    id: "project_id",
    fields: [
      "project_id",
      "permit_location",
      "description",
      "original_address1",
      "original_city",
      "original_state",
      "original_zip",
      "latitude",
      "longitude"
    ]
  },
  {
    key: "austin.certificates_of_occupancy",
    origin: "https://data.austintexas.gov",
    dataset: "f9mz-m6dy",
    id: "project_id",
    fields: [
      "project_id",
      "permit_location",
      "description",
      "original_address1",
      "original_city",
      "original_state",
      "original_zip",
      "permit_class_mapped"
    ]
  },
  {
    key: "texas.sales_tax_locations.austin",
    origin: "https://data.texas.gov",
    dataset: "3kx8-uryv",
    id: "tax_location",
    fields: [
      "tp_number",
      "loc_number",
      "loc_name",
      "address_number",
      "address_text",
      "loc_city",
      "loc_state",
      "loc_zip"
    ]
  }
];
var hash = (value) => `sha256:${createHash("sha256").update(JSON.stringify(value)).digest("hex")}`;
var text = (value) => typeof value === "string" ? value.trim().slice(0, 4e3) : "";
var phone2 = (value) => typeof value === "string" && /^[+\d().\s-]{7,30}(?:\s*(?:x|ext\.?)\s*\d+)?$/i.test(value) ? value.trim() : null;
var email2 = (value) => typeof value === "string" && /^[^\s@;]+@[^\s@;]+\.[^\s@;]+$/.test(value) ? value.trim() : null;
async function enrichMerchantContacts(command, dependencies) {
  validate(command.opportunities);
  command.signal.throwIfAborted();
  const checkedAt = dependencies.now().toISOString();
  const empty2 = (item, state) => ({
    opportunityId: item.id,
    state,
    merchantName: null,
    website: null,
    contacts: [],
    contactEvidence: [],
    checkedAt,
    purchasingAuthority: "UNCONFIRMED"
  });
  const facts = /* @__PURE__ */ new Map(), failed = /* @__PURE__ */ new Set(), missing = /* @__PURE__ */ new Set();
  await Promise.all(
    sources.map(async (source) => {
      const ids = [
        ...new Set(
          command.opportunities.flatMap(
            (item) => item.evidence.filter((evidence) => evidence.sourceKey === source.key).map((evidence) => evidence.recordId)
          )
        )
      ];
      if (!ids.length) return;
      const url = new URL(`${source.origin}/resource/${source.dataset}.json`);
      const where = source.id === "tax_location" ? `(${ids.map((id) => {
        const [taxpayer, location] = id.split(":");
        return `(tp_number='${taxpayer}' AND loc_number='${location}')`;
      }).join(" OR ")}) AND loc_city='AUSTIN' AND loc_state='TX'` : `${source.id} in (${ids.map((id) => `'${id}'`).join(",")})${source.id === "project_id" ? " AND permit_class_mapped='Commercial'" : ""}`;
      url.search = new URLSearchParams({
        $select: source.fields.join(","),
        $where: where,
        $limit: String(ids.length)
      }).toString();
      try {
        const response = await dependencies.json(
          url.href,
          void 0,
          command.signal
        );
        if (response.status !== 200 || !Array.isArray(response.body) || response.body.length > 40)
          throw new Error("MERCHANT_SOURCE_UNAVAILABLE");
        for (const row of response.body) {
          if (!row || typeof row !== "object" || Array.isArray(row))
            throw new Error("MERCHANT_SOURCE_INVALID");
          const fields = row;
          const id = source.id === "tax_location" ? `${text(fields.tp_number)}:${text(fields.loc_number)}` : String(fields[source.id] ?? "");
          if (ids.includes(id))
            facts.set(`${source.key}:${id}`, row);
        }
        for (const id of ids)
          if (!facts.has(`${source.key}:${id}`))
            missing.add(`${source.key}:${id}`);
      } catch {
        command.signal.throwIfAborted();
        failed.add(source.key);
      }
    })
  );
  const sites2 = /* @__PURE__ */ new Map(), invalid = /* @__PURE__ */ new Map();
  for (const item of command.opportunities) {
    if (item.evidence.some(
      (evidence) => failed.has(evidence.sourceKey) || missing.has(`${evidence.sourceKey}:${evidence.recordId}`)
    )) {
      invalid.set(item.id, empty2(item, "SOURCE_UNAVAILABLE"));
      continue;
    }
    let missingMetadata = false;
    const candidates = item.evidence.flatMap((evidence) => {
      const row = facts.get(`${evidence.sourceKey}:${evidence.recordId}`);
      if (!row) return [];
      const sign = evidence.sourceKey === sources[0].key;
      const tax = evidence.sourceKey === "texas.sales_tax_locations.austin";
      const occupancy = evidence.sourceKey === "austin.certificates_of_occupancy";
      const streetAddress = tax ? text(row.address_number) && text(row.address_text) ? `${text(row.address_number)} ${text(row.address_text)}` : "" : text(row[sign ? "permit_location_name" : "original_address1"]);
      if (tax && (!streetAddress || !text(row.loc_name) || !text(row.loc_city) || !text(row.loc_state)) || occupancy && (!streetAddress || !text(row.original_city) || !text(row.original_state) || text(row.permit_class_mapped).toLowerCase() !== "commercial")) {
        missingMetadata = true;
        return [];
      }
      if (!/^\d+[A-Za-z]?(?:-\d+)?\s+/.test(streetAddress)) return [];
      return [
        {
          opportunityId: item.id,
          streetAddress,
          hints: tax ? [text(row.loc_name)] : [
            text(row[sign ? "permit_description" : "permit_location"]),
            ...sign ? [] : [text(row.description)]
          ].filter(Boolean),
          city: text(row[tax ? "loc_city" : sign ? "city" : "original_city"]),
          state: text(
            row[tax ? "loc_state" : sign ? "state" : "original_state"]
          ),
          postalCode: text(
            row[tax ? "loc_zip" : sign ? "zip_code" : "original_zip"]
          )
        }
      ];
    });
    if (missingMetadata) {
      invalid.set(item.id, empty2(item, "SOURCE_UNAVAILABLE"));
      continue;
    }
    if (!candidates.length) {
      invalid.set(item.id, empty2(item, "IDENTITY_UNKNOWN"));
      continue;
    }
    const locations = new Set(
      candidates.map(
        (site2) => site2.streetAddress.toUpperCase().replace(/\b(?:STREET|ST)\b/g, "ST").replace(/\b(?:ROAD|RD)\b/g, "RD").replace(/\b(?:BOULEVARD|BLVD)\b/g, "BLVD").replace(/[^A-Z0-9]/g, "")
      )
    );
    if (locations.size > 1) {
      invalid.set(item.id, empty2(item, "AMBIGUOUS"));
      continue;
    }
    const site = {
      ...candidates[0],
      hints: candidates.flatMap((candidate) => candidate.hints)
    };
    if (site.state.toUpperCase() !== "TX" || site.city.toUpperCase() !== "AUSTIN") {
      invalid.set(item.id, empty2(item, "IDENTITY_UNKNOWN"));
      continue;
    }
    sites2.set(item.id, site);
  }
  const houses = [
    ...new Set(
      [...sites2.values()].map((site) => /^\d+[A-Za-z]?(?:-\d+)?/.exec(site.streetAddress)?.[0]).filter((value) => Boolean(value))
    )
  ];
  let places = [];
  if (houses.length) {
    const query = `[out:json][timeout:12];(${houses.map((house) => `nwr["addr:housenumber"="${house}"](30.0,-98.05,30.65,-97.4);`).join("")});out tags center 1000;`;
    try {
      const response = await dependencies.json(
        "https://maps.vk.com/osm/tools/overpass/api/interpreter",
        new URLSearchParams({ data: query }).toString(),
        command.signal
      );
      const body = response.body;
      if (response.status !== 200 || !body || body.remark || !Array.isArray(body.elements) || body.elements.length >= 1e3)
        throw new Error("MERCHANT_DIRECTORY_UNAVAILABLE");
      const valid = (value) => Boolean(
        value && typeof value === "object" && ["node", "way", "relation"].includes(
          value.type
        ) && Number.isSafeInteger(value.id) && value.tags && Object.values(value.tags).every(
          (tag) => typeof tag === "string"
        )
      );
      if (!body.elements.every(valid))
        throw new Error("MERCHANT_DIRECTORY_INVALID");
      places = body.elements;
    } catch {
      command.signal.throwIfAborted();
      for (const item of command.opportunities)
        if (sites2.has(item.id))
          invalid.set(item.id, empty2(item, "SOURCE_UNAVAILABLE"));
    }
  }
  const results = [];
  let position = 0;
  const byId = /* @__PURE__ */ new Map();
  await Promise.all(
    Array.from(
      { length: Math.min(2, command.opportunities.length) },
      async () => {
        while (position < command.opportunities.length) {
          const item = command.opportunities[position++];
          if (invalid.has(item.id)) {
            byId.set(item.id, invalid.get(item.id));
            continue;
          }
          const site = sites2.get(item.id);
          const match = matchMerchantPlace(site, places);
          if (match.state !== "MATCHED" || !match.place || !match.merchantName) {
            byId.set(
              item.id,
              empty2(
                item,
                match.state === "AMBIGUOUS" ? "AMBIGUOUS" : match.state === "IDENTITY_UNKNOWN" ? "IDENTITY_UNKNOWN" : "NO_PUBLIC_MATCH"
              )
            );
            continue;
          }
          const base = {
            ...empty2(item, match.website ? "WEBSITE_ONLY" : "NO_PUBLIC_MATCH"),
            merchantName: match.merchantName,
            website: match.website ?? null
          };
          const contacts = [], evidence = [];
          const osm = {
            sourceKey: "merchant.osm",
            recordId: `${match.place.type}:${match.place.id}`,
            url: `https://www.openstreetmap.org/${match.place.type}/${match.place.id}`,
            observedAt: checkedAt,
            rawHash: hash(match.place),
            license: "APPROVED",
            licenseUrl: "https://opendatacommons.org/licenses/odbl/1.0/",
            attribution: "\xA9 OpenStreetMap contributors \xB7 ODbL"
          };
          const add = (proof, name, role, contactPhone, contactEmail, kind) => {
            if (!name && !contactPhone && !contactEmail) return;
            const fingerprint = hash([
              proof.sourceKey,
              proof.recordId,
              name,
              role,
              contactPhone,
              contactEmail
            ]).slice(-20);
            contacts.push({
              id: `${item.id}:merchant:${fingerprint}`,
              opportunityId: item.id,
              businessName: item.businessName,
              address: item.address,
              merchantName: match.merchantName,
              website: proof.sourceKey === "merchant.official_website" ? new URL(proof.url).origin : match.website,
              name,
              role,
              phone: contactPhone,
              email: contactEmail,
              contactKind: kind,
              purchasingAuthority: "UNCONFIRMED",
              status: "UNVERIFIED",
              permission: "PUBLIC_SOURCE",
              provenance: proof
            });
            if (!evidence.some(
              (source) => source.url === proof.url && source.rawHash === proof.rawHash
            ))
              evidence.push(proof);
          };
          const tags = match.place.tags;
          add(
            osm,
            null,
            "Business contact",
            phone2(tags["contact:phone"] ?? tags.phone),
            email2(tags["contact:email"] ?? tags.email),
            "BUSINESS_CHANNEL"
          );
          let state = contacts.length ? "BUSINESS_CHANNEL" : base.state;
          if (match.website) {
            const websiteSignal = AbortSignal.any([
              command.signal,
              AbortSignal.timeout(6e3)
            ]);
            const pending = [match.website], seen = /* @__PURE__ */ new Set();
            for (let pageNumber = 0; pageNumber < 3 && pending.length; pageNumber++) {
              const url = pending.shift();
              if (seen.has(url)) continue;
              seen.add(url);
              let page;
              try {
                page = await dependencies.readWebsite(url, websiteSignal);
              } catch {
                command.signal.throwIfAborted();
                state = "SOURCE_UNAVAILABLE";
                break;
              }
              if (page.state !== "READY") {
                if (pageNumber === 0)
                  state = page.state === "ROBOTS_DENIED" ? "ROBOTS_DENIED" : "SOURCE_UNAVAILABLE";
                continue;
              }
              const parsed = inspectMerchantWebsite(page.html, page.url, {
                merchantName: match.merchantName,
                streetAddress: site.streetAddress,
                city: site.city,
                postalCode: site.postalCode
              });
              if (pageNumber === 0)
                pending.push(
                  ...parsed.links.filter((link) => !seen.has(link)).slice(0, 2)
                );
              if (!parsed.identityMatches) continue;
              const proof = {
                sourceKey: "merchant.official_website",
                recordId: hash(page.url),
                url: page.url,
                observedAt: checkedAt,
                rawHash: hash(page.html),
                license: "APPROVED",
                licenseUrl: page.url,
                attribution: "Public business facts from the merchant website"
              };
              add(
                proof,
                null,
                "Business contact",
                parsed.phone,
                parsed.email,
                "BUSINESS_CHANNEL"
              );
              for (const person of parsed.people)
                add(
                  proof,
                  person.name,
                  person.role,
                  person.phone,
                  person.email,
                  "PERSON"
                );
              state = contacts.some(
                (contact) => contact.contactKind === "PERSON" && (contact.phone || contact.email)
              ) ? "RELEVANT_PERSON" : contacts.some((contact) => contact.phone || contact.email) ? "BUSINESS_CHANNEL" : "WEBSITE_ONLY";
            }
          }
          const phoneKey2 = (value) => value?.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
          const channels = contacts.filter(
            (contact) => contact.contactKind === "BUSINESS_CHANNEL"
          );
          const clean = contacts.map(
            (contact) => contact.contactKind === "PERSON" ? {
              ...contact,
              phone: contact.phone && channels.some(
                (channel) => phoneKey2(channel.phone) === phoneKey2(contact.phone)
              ) ? null : contact.phone,
              email: contact.email && channels.some(
                (channel) => channel.email?.toLowerCase() === contact.email?.toLowerCase()
              ) ? null : contact.email
            } : contact
          );
          const unique = clean.filter(
            (contact, index) => !clean.slice(index + 1).some(
              (other) => other.name === contact.name && other.phone === contact.phone && other.email === contact.email && other.role === contact.role
            )
          );
          if (state !== "SOURCE_UNAVAILABLE" && state !== "ROBOTS_DENIED")
            state = unique.some(
              (contact) => contact.contactKind === "PERSON" && (contact.phone || contact.email)
            ) ? "RELEVANT_PERSON" : unique.some((contact) => contact.phone || contact.email) ? "BUSINESS_CHANNEL" : base.state;
          byId.set(item.id, {
            ...base,
            state,
            contacts: unique,
            contactEvidence: evidence
          });
        }
      }
    )
  );
  for (const item of command.opportunities) results.push(byId.get(item.id));
  return { results };
}
function validate(items) {
  if (!Array.isArray(items) || items.length > 20)
    throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
  const ids = /* @__PURE__ */ new Set(), organizations = /* @__PURE__ */ new Set(), records = /* @__PURE__ */ new Set();
  for (const item of items) {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || !item.id.trim() || item.id.length > 160 || ids.has(item.id) || typeof item.organizationId !== "string" || !item.organizationId || typeof item.businessName !== "string" || item.businessName.length > 300 || typeof item.address !== "string" || item.address.length > 500 || !Array.isArray(item.evidence) || item.evidence.length > 8)
      throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
    ids.add(item.id);
    organizations.add(item.organizationId);
    for (const evidence of item.evidence) {
      if (!evidence || typeof evidence.sourceKey !== "string" || typeof evidence.recordId !== "string")
        throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
      if (sources.some((source) => source.key === evidence.sourceKey)) {
        const validId = evidence.sourceKey === "texas.sales_tax_locations.austin" ? /^\d{1,20}:\d{1,20}$/.test(evidence.recordId) : /^\d{1,20}$/.test(evidence.recordId);
        if (!validId) throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
        records.add(`${evidence.sourceKey}:${evidence.recordId}`);
      }
    }
  }
  if (organizations.size > 1 || records.size > 40)
    throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
}

// apps/web/src/lib/opportunities/merchant-site-reader.ts
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";
var MERCHANT_USER_AGENT = "SignFlowContactBot/0.1 (public business contact discovery; mailto:support@signflow.app)";
function isPublicMerchantIp(address) {
  const version = isIP(address);
  if (version === 6) {
    const segments = new URL(`https://[${address}]/`).hostname.slice(1, -1).toLowerCase();
    const second = parseInt(segments.split(":")[1] || "0", 16);
    return /^[23]/.test(segments) && !(segments.startsWith("2001:") && (second <= 511 || second === 3512)) && !segments.startsWith("2002:") && !segments.startsWith("3fff:");
  }
  if (version !== 4) return false;
  const [a, b, c] = address.split(".").map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || a === 100 && b >= 64 && b <= 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && (b === 168 || b === 0 && (c === 0 || c === 2)) || a === 198 && (b === 18 || b === 19 || b === 51 && c === 100) || a === 203 && b === 0 && c === 113);
}
function safeUrl(input) {
  const url = new URL(input);
  if (input.length > 2048 || url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443" || isIP(url.hostname.replace(/^\[|\]$/g, "")) || !url.hostname.includes(".") || /(?:^|\.)(?:localhost|local|internal|test|invalid|onion)$/.test(
    url.hostname
  ))
    throw new Error("MERCHANT_URL_INVALID");
  url.hash = "";
  return url;
}
function robotsAllows(robots, path) {
  const normalize = (value) => value.replace(/%[a-f0-9]{2}/gi, (encoded) => {
    const character = String.fromCharCode(parseInt(encoded.slice(1), 16));
    return /[A-Za-z0-9._~-]/.test(character) ? character : encoded.toUpperCase();
  });
  path = normalize(path);
  const groups = [];
  let group = {
    agents: [],
    rules: []
  };
  for (const line of robots.slice(0, 262144).split(/\r?\n/)) {
    const match = /^\s*([^:#]+)\s*:\s*([^#]*)/.exec(line);
    if (!match) continue;
    const field = match[1].trim().toLowerCase(), value = match[2].trim();
    if (field === "user-agent") {
      if (group.rules.length) {
        groups.push(group);
        group = { agents: [], rules: [] };
      }
      if (value) group.agents.push(value.toLowerCase());
    } else if ((field === "allow" || field === "disallow") && group.agents.length && value.startsWith("/")) {
      group.rules.push({ allow: field === "allow", path: value });
    }
  }
  if (group.agents.length) groups.push(group);
  const specific = groups.filter(
    (item) => item.agents.some(
      (agent) => agent !== "*" && "signflowcontactbot".includes(agent)
    )
  );
  const applicable = specific.length ? specific : groups.filter((item) => item.agents.includes("*"));
  const matches = applicable.flatMap((item) => item.rules).filter((rule) => {
    const pattern = normalize(rule.path).replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    return new RegExp(`^${pattern}`).test(path);
  }).sort(
    (a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow)
  );
  return matches[0]?.allow ?? true;
}
function createMerchantSiteReader(dependencies = {
  resolve: (host) => lookup(host, { all: true, verbatim: true }),
  request: requestPinnedPage
}) {
  async function fetchChecked(url, signal, bytes) {
    signal.throwIfAborted();
    const addresses = await dependencies.resolve(url.hostname);
    if (!addresses.length || addresses.some((item) => !isPublicMerchantIp(item.address)))
      throw new Error("MERCHANT_DNS_NOT_PUBLIC");
    const address = addresses.find((item) => item.family === 4) ?? addresses[0];
    return dependencies.request(url.href, address.address, signal, bytes);
  }
  async function read(input, requestSignal, depth = 0) {
    try {
      if (depth > 2) throw new Error("MERCHANT_REDIRECT_LIMIT");
      const url = safeUrl(input);
      const signal = AbortSignal.any([
        requestSignal,
        AbortSignal.timeout(6e3)
      ]);
      const robotsUrl = new URL("/robots.txt", url.origin);
      const robots = await fetchChecked(robotsUrl, signal, 262144);
      if (robots.status >= 500 || robots.status === 429 || robots.status === 401 || robots.status === 403 || robots.status >= 300 && robots.status < 400)
        throw new Error("MERCHANT_ROBOTS_UNAVAILABLE");
      if (robots.status >= 200 && robots.status < 300 && !robotsAllows(robots.text, url.pathname + url.search))
        return { state: "ROBOTS_DENIED", html: "", url: url.href };
      const page = await fetchChecked(url, signal, 524288);
      if (page.status >= 300 && page.status < 400 && page.location) {
        const next = safeUrl(new URL(page.location, url).href);
        if (next.hostname.replace(/^www\./, "") !== url.hostname.replace(/^www\./, ""))
          throw new Error("MERCHANT_REDIRECT_ORIGIN_DENIED");
        return read(next.href, requestSignal, depth + 1);
      }
      if (page.status < 200 || page.status >= 300 || !/^(?:text\/html|application\/xhtml\+xml)/i.test(page.contentType))
        throw new Error("MERCHANT_PAGE_UNAVAILABLE");
      return { state: "READY", html: page.text, url: url.href };
    } catch {
      requestSignal.throwIfAborted();
      return { state: "UNAVAILABLE", html: "", url: input };
    }
  }
  return { read };
}
function requestPinnedPage(urlText, address, signal, maxBytes) {
  const url = new URL(urlText);
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      url,
      {
        method: "GET",
        agent: false,
        servername: url.hostname,
        family: isIP(address),
        lookup: (_host, _options, callback) => callback(null, address, isIP(address)),
        headers: {
          "user-agent": MERCHANT_USER_AGENT,
          accept: "text/html,text/plain;q=0.9",
          "accept-encoding": "identity"
        },
        signal
      },
      (response) => {
        let bytes = 0;
        const chunks = [];
        response.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes > maxBytes) {
            response.destroy(new Error("MERCHANT_PAGE_TOO_LARGE"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("error", reject);
        response.on(
          "end",
          () => resolve({
            status: response.statusCode ?? 502,
            text: Buffer.concat(chunks).toString("utf8"),
            contentType: String(response.headers["content-type"] ?? ""),
            location: typeof response.headers.location === "string" ? response.headers.location : null
          })
        );
      }
    );
    req.on("error", reject);
    req.end();
  });
}

// .scratch/discovery-contacts-rollout/check-merchant-live.ts
var startedAt = (/* @__PURE__ */ new Date()).toISOString();
var catalogResponse = await fetch("http://localhost:3000/api/public-opportunities?scope=catalog", { signal: AbortSignal.timeout(6e4) });
var catalog = await catalogResponse.json();
if (!catalogResponse.ok || !Array.isArray(catalog.items)) throw new Error("CATALOG_UNAVAILABLE");
var requests = [];
var sites = createMerchantSiteReader();
var websitesRead = 0;
var pagesReady = 0;
var collected = [];
var limit = Number(process.env.MERCHANT_CHECK_LIMIT ?? 40);
for (let index = 0; index < Math.min(limit, catalog.items.length); index += 20) {
  const opportunities = catalog.items.slice(index, index + 20).map((item) => ({ id: item.id, organizationId: item.organizationId, businessName: item.businessName, address: item.address, evidence: item.evidence.filter((e) => ["austin.sign_banner_permits", "austin.construction_permits.commercial", "austin.certificates_of_occupancy", "texas.sales_tax_locations.austin"].includes(e.sourceKey)).map((e) => ({ sourceKey: e.sourceKey, recordId: e.recordId })) }));
  const result2 = await enrichMerchantContacts({ opportunities, signal: AbortSignal.timeout(9e4) }, { now: () => /* @__PURE__ */ new Date(), json: async (url, body, signal) => {
    if (body && process.env.MERCHANT_DIRECTORY_CHECK === "vk") url = "https://maps.vk.com/osm/tools/overpass/api/interpreter";
    const response = await fetch(url, { method: body ? "POST" : "GET", body, signal, redirect: "error", headers: { "user-agent": MERCHANT_USER_AGENT, accept: "application/json", ...body ? { "content-type": "application/x-www-form-urlencoded" } : {} } });
    let data = null;
    try {
      data = await response.json();
    } catch {
    }
    requests.push({ provider: new URL(url).hostname.includes("austin") ? "municipal" : "osm", status: response.status, rows: Array.isArray(data) ? data.length : Array.isArray(data?.elements) ? data.elements.length : 0, isJson: data !== null, hasRemark: Boolean(data?.remark), truncated: Array.isArray(data?.elements) && data.elements.length >= 1e3 });
    return { status: response.status, body: data };
  }, readWebsite: async (url, signal) => {
    websitesRead++;
    const page = await sites.read(url, signal);
    if (page.state === "READY") pagesReady++;
    return page;
  } });
  collected.push(...result2.results);
  process.stdout.write(JSON.stringify({ processed: collected.length, states: countStates(), websitesRead, pagesReady }) + "\n");
}
function countStates() {
  const states = {};
  for (const item of collected) states[item.state] = (states[item.state] ?? 0) + 1;
  return states;
}
var result = { startedAt, finishedAt: (/* @__PURE__ */ new Date()).toISOString(), catalogCount: catalog.items.length, processed: collected.length, states: countStates(), websiteCandidates: collected.filter((item) => item.website).length, websitesRead, pagesReady, phoneCount: collected.flatMap((item) => item.contacts).filter((item) => item.phone).length, emailCount: collected.flatMap((item) => item.contacts).filter((item) => item.email).length, personCount: collected.flatMap((item) => item.contacts).filter((item) => item.contactKind === "PERSON").length, requests, rawResponsesSaved: false, personalContactFieldsPrinted: false, cloudWrites: 0 };
await writeFile(process.env.MERCHANT_DIRECTORY_CHECK === "vk" ? ".scratch/discovery-contacts-rollout/merchant-vk-live-result.json" : ".scratch/discovery-contacts-rollout/merchant-live-result.json", JSON.stringify(result, null, 2) + "\n");
process.stdout.write(JSON.stringify(result) + "\n");

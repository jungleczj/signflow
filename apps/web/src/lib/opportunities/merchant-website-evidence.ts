import type { WebsiteEvidence, WebsitePerson } from "./merchant-contact-types";
import { readSocialLinks } from "./contact-read-model";

type RecordValue = Record<string, unknown>;
type Expected = {
  merchantName: string;
  streetAddress: string;
  city: string;
  postalCode: string;
};
type Element = {
  tag: string;
  attrs: Record<string, string>;
  parent: Element | null;
  parts: (string | Element)[];
  hidden: boolean;
};

// Metadata and markup are untrusted data. Bounds apply before parsing, including
// to otherwise valid documents; nothing here executes JS or requests a URL.
const MAX_HTML = 512_000;
const MAX_NODES = 6_000;
const MAX_DEPTH = 32;
const ORGANIZATION_TYPES = new Set([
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
  "TouristInformationCenter",
]);
const empty = (): WebsiteEvidence => ({
  identityMatches: false,
  businessName: null,
  phone: null,
  email: null,
  people: [],
  links: [],
  socialLinks: [],
  whatsappPhoneMatch: "NOT_PUBLISHED_IN_SOURCE",
});
const record = (value: unknown): RecordValue | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as RecordValue)
    : null;
const list = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [value];
const str = (value: unknown, limit = 250): string | null =>
  typeof value === "string" &&
  value.trim() &&
  value.length <= limit &&
  !/[\u0000-\u001f]/.test(value)
    ? value.trim()
    : null;

function decode(value: string): string {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|amp|quot|apos|nbsp|lt|gt);/gi,
    (raw, entity: string) => {
      const named: Record<string, string> = {
        amp: "&",
        quot: '"',
        apos: "'",
        nbsp: " ",
        lt: "<",
        gt: ">",
      };
      const key = entity.toLowerCase();
      if (!key.startsWith("#")) return named[key] ?? raw;
      const code = Number.parseInt(
        key.startsWith("#x") ? key.slice(2) : key.slice(1),
        key.startsWith("#x") ? 16 : 10,
      );
      return code >= 32 &&
        code <= 0x10ffff &&
        !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : " ";
    },
  );
}

const words = (value: string) =>
  decode(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
const nameKey = (value: string) =>
  words(value)
    .replace(/\b(?:LLC|INCORPORATED|INC|CORPORATION|CORP|LTD|LIMITED)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

function streetKey(value: string, city: string): string {
  let line = value.split(/[\r\n]/)[0] ?? "";
  line = line.replace(/^\s*(?:address|visit us at)\s*:?\s*/i, "");
  const cityKey = words(city);
  let normalized = words(line.replace(/#/g, " UNIT "));
  if (cityKey) normalized = normalized.split(` ${cityKey}`)[0] ?? normalized;
  normalized = normalized.replace(/\s+[A-Z]{2}\s+\d{5}(?:\s+\d{4})?$/, "");
  const substitutions: Record<string, string> = {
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
    APT: "UNIT",
  };
  return normalized
    .replace(/\b[A-Z]+\b/g, (word) => substitutions[word] ?? word)
    .replace(/\s+/g, " ")
    .trim();
}

function addressMatches(value: unknown, expected: Expected): boolean {
  const address = record(value);
  const rawStreet = address ? address.streetAddress : value;
  const street =
    typeof rawStreet === "string" &&
    rawStreet.length <= 350 &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(rawStreet)
      ? rawStreet.trim()
      : null;
  if (!street || !/^\d/.test(expected.streetAddress.trim())) return false;
  if (
    streetKey(street, expected.city) !==
    streetKey(expected.streetAddress, expected.city)
  )
    return false;
  const city = address ? str(address.addressLocality) : null;
  const postal = address
    ? str(address.postalCode)
    : street.match(/\b[A-Z]{2}\s+(\d{5})(?:-\d{4})?\b/i)?.[1];
  if (city && expected.city && words(city) !== words(expected.city))
    return false;
  if (
    postal &&
    expected.postalCode &&
    postal.slice(0, 5) !== expected.postalCode.slice(0, 5)
  )
    return false;
  return true;
}

function attributes(source: string): Record<string, string> {
  const result: Record<string, string> = Object.create(null);
  for (const match of source.matchAll(
    /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g,
  )) {
    const key = match[1]?.toLowerCase();
    if (key && !Object.hasOwn(result, key))
      result[key] = decode(match[2] ?? match[3] ?? match[4] ?? "");
  }
  return result;
}

function markup(html: string): { nodes: Element[]; roots: RecordValue[] } {
  const roots: RecordValue[] = [];
  let scriptCount = 0;
  const activeHtml = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(template|noscript|textarea)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ");
  const withoutScripts = activeHtml.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi,
    (_whole, attrs: string, text: string) => {
      if (
        ++scriptCount > 32 ||
        text.length > 128_000 ||
        attributes(attrs).type?.toLowerCase() !== "application/ld+json"
      )
        return " ";
      try {
        const pending = [
          { value: JSON.parse(text) as unknown, depth: 0, excluded: false },
        ];
        let count = 0;
        const parsed: RecordValue[] = [];
        while (pending.length) {
          const item = pending.pop()!;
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
                  excluded:
                    item.excluded ||
                    /^(?:author|itemReviewed|review|citation|mentions|about)$/i.test(
                      key,
                    ),
                });
            }
          }
        }
        roots.push(...parsed.reverse());
      } catch {
        /* Malformed metadata cannot authorize a contact. */
      }
      return " ";
    },
  );
  const root: Element = {
    tag: "root",
    attrs: {},
    parent: null,
    parts: [],
    hidden: false,
  };
  const stack = [root];
  const nodes: Element[] = [];
  const tokens = withoutScripts.matchAll(
    /<!--[\s\S]*?-->|<\/?[a-zA-Z][^>]*>|[^<]+|</g,
  );
  for (const token of tokens) {
    const raw = token[0];
    if (raw.startsWith("<!--")) continue;
    const closing = raw.match(/^<\/([a-zA-Z0-9:-]+)/);
    if (closing) {
      let index = stack.length - 1;
      while (index > 0 && stack[index]!.tag !== closing[1]?.toLowerCase())
        index -= 1;
      if (index > 0) stack.length = index;
      continue;
    }
    const opening = raw.match(/^<([a-zA-Z0-9:-]+)([\s\S]*?)\/?\s*>$/);
    const parent = stack[stack.length - 1]!;
    if (!opening) {
      parent.parts.push(decode(raw));
      continue;
    }
    if (nodes.length >= MAX_NODES || stack.length >= MAX_DEPTH)
      return { nodes: [], roots: [] };
    const tag = opening[1]!.toLowerCase();
    if (tag === "br") {
      parent.parts.push("\n");
      continue;
    }
    const attrs = attributes(opening[2]!);
    const node: Element = {
      tag,
      attrs,
      parent,
      parts: [],
      hidden:
        parent.hidden ||
        /^(?:script|style|template|noscript|iframe|svg|head|title)$/.test(
          tag,
        ) ||
        Object.hasOwn(attrs, "hidden") ||
        attrs["aria-hidden"] === "true" ||
        /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(
          attrs.style ?? "",
        ),
    };
    parent.parts.push(node);
    nodes.push(node);
    if (
      !/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(
        tag,
      ) &&
      !raw.endsWith("/>")
    )
      stack.push(node);
  }
  return { nodes, roots };
}

function validPage(pageUrl: string): URL | null {
  try {
    const url = new URL(pageUrl);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port
      ? url
      : null;
  } catch {
    return null;
  }
}

function email(value: unknown): string | null {
  const text = str(value);
  if (!text) return null;
  const normalized = text.replace(/^mailto:/i, "").trim();
  return /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,63}$/i.test(
    normalized,
  ) && !/^(?:firstname|lastname|yourname|name|example)@/i.test(normalized)
    ? normalized
    : null;
}
function phone(value: unknown): string | null {
  const text = str(value, 80)?.replace(/^tel:/i, "").trim();
  if (!text || !/^\+?[\d\s().-]+(?:\s*(?:ext\.?|x)\s*\d{1,6})?$/i.test(text))
    return null;
  const number = text.split(/\s*(?:ext\.?|x)\s*/i)[0]!.replace(/\D/g, "");
  return number.length >= 10 && number.length <= 15 && !/^0+$/.test(number)
    ? text
    : null;
}
const phoneKey = (value: string) =>
  value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

function organization(object: RecordValue): boolean {
  return list(object["@type"]).some(
    (type) =>
      typeof type === "string" &&
      ORGANIZATION_TYPES.has(type.replace(/^https?:\/\/schema.org\//, "")),
  );
}

export function inspectMerchantWebsite(
  html: string,
  pageUrl: string,
  expected: Expected,
): WebsiteEvidence {
  const base = validPage(pageUrl);
  if (
    !base ||
    html.length > MAX_HTML ||
    !nameKey(expected.merchantName) ||
    !expected.streetAddress.trim()
  )
    return empty();
  const { nodes, roots } = markup(html);
  const texts = new Map<Element, string>();
  const textOf = (node: Element): string => {
    if (node.hidden) return "";
    const cached = texts.get(node);
    if (cached !== undefined) return cached;
    const value = node.parts
      .map((part) => (typeof part === "string" ? part : textOf(part)))
      .join(" ");
    texts.set(node, value);
    return value;
  };
  const id = (value: unknown): string | null => {
    const raw = str(value, 500);
    if (!raw) return null;
    try {
      return new URL(raw, base).href;
    } catch {
      return null;
    }
  };
  const byId = new Map<string, RecordValue | null>();
  for (const object of roots) {
    const key = id(object["@id"]);
    if (key && Object.keys(object).length > 1)
      byId.set(key, byId.has(key) ? null : object);
  }
  const resolve = (value: unknown): RecordValue | null => {
    const object = record(value);
    if (!object) return null;
    return Object.keys(object).length === 1 && Object.hasOwn(object, "@id")
      ? (byId.get(id(object["@id"]) ?? "") ?? null)
      : object;
  };
  const matchingName = (value: unknown): boolean =>
    list(value).some(
      (name) =>
        typeof name === "string" &&
        nameKey(name) === nameKey(expected.merchantName),
    );
  const orgs = roots.filter((object) => {
    if (
      !organization(object) ||
      !(matchingName(object.name) || matchingName(object.alternateName))
    )
      return false;
    if (
      !list(object.address).some((address) =>
        addressMatches(resolve(address) ?? address, expected),
      )
    )
      return false;
    if (
      object.url &&
      !list(object.url).some(
        (url) => validPage(String(url))?.origin === base.origin,
      )
    )
      return false;
    return true;
  });
  const visible = nodes.filter((node) => !node.hidden);
  const heading = visible.find(
    (node) => /^(?:h1|h2)$/.test(node.tag) && matchingName(textOf(node).trim()),
  );
  const visibleAddress = visible.some(
    (node) =>
      /^(?:address|p|span|li)$/.test(node.tag) &&
      textOf(node).length <= 350 &&
      addressMatches(textOf(node).trim(), expected),
  );
  const identityMatches = orgs.length > 0 || Boolean(heading && visibleAddress);
  const links: string[] = [];
  for (const node of visible) {
    if (
      node.tag !== "a" ||
      !node.attrs.href ||
      !textOf(node).trim() ||
      Object.hasOwn(node.attrs, "download")
    )
      continue;
    try {
      const url = new URL(node.attrs.href, base);
      const path = decodeURIComponent(url.pathname);
      const navigationPath = path.replace(/\.(?:html?|php|aspx?)$/i, "");
      if (
        url.protocol !== "https:" ||
        url.origin !== base.origin ||
        url.username ||
        url.password ||
        url.search ||
        !/(?:^|\/)(?:contact(?:-us)?|about(?:-us)?|our-team|team|leadership|company)(?:\/|$)/i.test(
          navigationPath,
        ) ||
        /(?:login|sign.?in|auth|account|logout|download)/i.test(path) ||
        /\.[a-z0-9]{1,8}$/i.test(navigationPath)
      )
        continue;
      url.hash = "";
      if (url.href !== base.href && !links.includes(url.href))
        links.push(url.href);
      if (links.length === 2) break;
    } catch {
      /* Invalid and encoded unsafe links are not crawl targets. */
    }
  }
  if (!identityMatches) return { ...empty(), links };
  const businessName =
    str(orgs[0]?.name) ??
    str(orgs[0]?.alternateName) ??
    (heading ? textOf(heading).trim() : expected.merchantName);
  let businessPhone: string | null = null;
  let businessEmail: string | null = null;
  const organizationPhones = new Set<string>();
  const organizationEmails = new Set<string>();
  const businessChannels = (object: RecordValue) => {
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
  const safeBusinessContext = (node: Element): boolean => {
    for (
      let current: Element | null = node;
      current;
      current = current.parent
    ) {
      if (
        /^(?:author|person)$/i.test(current.attrs.itemprop ?? "") ||
        /\/Person\b/.test(current.attrs.itemtype ?? "") ||
        /(?:^|\s)author(?:\s|$)/i.test(current.attrs.rel ?? "") ||
        /(?:^|[\s_-])(?:author|byline|photographer)(?:[\s_-]|$)/i.test(
          current.attrs.class ?? "",
        ) ||
        (current.tag === "article" &&
          /(?:^|\s)(?:by\s+|author\b)/i.test(textOf(current)))
      )
        return false;
    }
    return true;
  };
  const publishedWhatsAppNumbers = new Set<string>();
  // Explicit published URI channels take precedence over display formatting.
  for (const node of [
    ...visible.filter((element) => element.tag === "a"),
    ...visible.filter((element) => element.tag !== "a"),
  ]) {
    if (!safeBusinessContext(node)) continue;
    const text = textOf(node).trim();
    if (node.tag === "a" && text) {
      if (/^tel:/i.test(node.attrs.href ?? ""))
        businessPhone ??= phone(node.attrs.href);
      if (/^mailto:/i.test(node.attrs.href ?? ""))
        businessEmail ??= email(node.attrs.href);
    }
    if (
      !/^(?:p|address|span|li)$/.test(node.tag) ||
      text.length > 350 ||
      /\b(?:pattern|example email|your email|placeholder)\b/i.test(text)
    )
      continue;
    const published = text
      .replace(/\s*[\[(]at[\])]\s*/gi, "@")
      .replace(/\s*[\[(]dot[\])]\s*/gi, ".");
    for (const match of published.matchAll(
      /\bWhatsApp(?: Business)?\s*[:\-]?\s*((?:\+?1[ .-]?)?\(?[2-9]\d{2}\)?[ .-]?[2-9]\d{2}[ .-]?\d{4})(?!\d)/gi,
    )) {
      const literal = match[1];
      if (phone(literal)) publishedWhatsAppNumbers.add(literal);
    }
    businessEmail ??= email(
      published.match(
        /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,63}/i,
      )?.[0],
    );
    businessPhone ??= phone(
      text.match(
        /(?:\+?\d|\(\d)[\d ().-]{8,24}\d(?:\s*(?:ext\.?|x)\s*\d{1,6})?/i,
      )?.[0],
    );
  }
  if (businessPhone) organizationPhones.add(phoneKey(businessPhone));
  if (businessEmail) organizationEmails.add(businessEmail.toLowerCase());
  const socialLinks: NonNullable<WebsiteEvidence["socialLinks"]>[number][] = [];
  const publishedUrls = [
    ...visible
      .filter(
        (node) =>
          node.tag === "a" &&
          safeBusinessContext(node) &&
          !Object.hasOwn(node.attrs, "download"),
      )
      .map((node) => node.attrs.href),
    ...orgs.flatMap((object) =>
      list(object.sameAs).filter(
        (value): value is string => typeof value === "string",
      ),
    ),
  ];
  for (const raw of publishedUrls.slice(0, 500)) {
    if (!raw) continue;
    try {
      const url = new URL(raw, base);
      if (url.protocol !== "https:" || url.username || url.password || url.port)
        continue;
      const host = url.hostname.replace(/^www\./, "");
      const platform =
        host === "wa.me" || host === "api.whatsapp.com"
          ? "WHATSAPP"
          : host === "linkedin.com"
            ? "LINKEDIN"
            : ["facebook.com", "m.facebook.com", "fb.com"].includes(host)
              ? "FACEBOOK"
              : host === "instagram.com"
                ? "INSTAGRAM"
                : host === "youtube.com"
                  ? "YOUTUBE"
                  : host === "tiktok.com"
                    ? "TIKTOK"
                    : ["twitter.com", "x.com"].includes(host)
                      ? "X"
                      : null;
      if (!platform) continue;
      // A company footer does not prove a personal profile belongs to the owner.
      if (
        platform === "LINKEDIN" &&
        !/^\/(?:company|showcase)\//.test(url.pathname)
      )
        continue;
      if (platform === "WHATSAPP") {
        const number =
          host === "wa.me"
            ? url.pathname.replace(/^\//, "").replace(/\/$/, "")
            : url.searchParams.get("phone");
        if (!number || !/^[1-9]\d{6,14}$/.test(number)) continue;
        url.search = "";
        if (host === "wa.me") url.pathname = "/" + number;
        else url.searchParams.set("phone", number);
      } else {
        if ([...url.searchParams.keys()].some((key) => !key.startsWith("utm_")))
          continue;
        url.search = "";
      }
      url.hash = "";
      const checked = readSocialLinks([{ platform, url: url.href }]);
      if (
        checked?.[0] &&
        !socialLinks.some((link) => link.url === checked[0]!.url)
      )
        socialLinks.push(checked[0]);
      if (socialLinks.length >= 14) break;
    } catch {
      /* Only source-published valid platform profiles are candidates. */
    }
  }
  const whatsapp = socialLinks.filter((link) => link.platform === "WHATSAPP");
  const knownPhone = businessPhone
    ?.split(/\b(?:ext\.?|x)\s*/i)[0]
    ?.replace(/\D/g, "")
    .replace(/^1(?=\d{10}$)/, "");
  const whatsappPhoneMatch: WebsiteEvidence["whatsappPhoneMatch"] =
    !whatsapp.length && !publishedWhatsAppNumbers.size
      ? "NOT_PUBLISHED_IN_SOURCE"
      : !knownPhone
        ? "PUBLISHED_NUMBER_UNASSESSED"
        : [...publishedWhatsAppNumbers].some(
              (number) =>
                number.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "") ===
                knownPhone,
            ) ||
            whatsapp.some((link) => {
              const url = new URL(link.url);
              return (
                (url.hostname === "wa.me"
                  ? url.pathname.slice(1)
                  : url.searchParams.get("phone")
                )?.replace(/^1(?=\d{10}$)/, "") === knownPhone
              );
            })
          ? "PUBLISHED_SAME_NUMBER"
          : "PUBLISHED_DIFFERENT_NUMBER";
  const ownOrg = (value: unknown): boolean =>
    list(value).some((entry) => {
      const object = resolve(entry);
      return Boolean(
        object &&
          (orgs.includes(object) ||
            (matchingName(object.name) &&
              (!object.address ||
                list(object.address).some((address) =>
                  addressMatches(resolve(address) ?? address, expected),
                )))),
      );
    });
  const linked = new Set<RecordValue>();
  for (const object of orgs)
    for (const field of ["employee", "employees", "member", "members"]) {
      for (const entry of list(object[field])) {
        const person = resolve(entry);
        if (person) linked.add(person);
      }
    }
  const people: WebsitePerson[] = [];
  for (const object of roots) {
    if (
      !list(object["@type"]).some(
        (type) =>
          typeof type === "string" &&
          /^(?:https?:\/\/schema.org\/)?Person$/.test(type),
      )
    )
      continue;
    const name = str(object.name, 120);
    const role = str(object.jobTitle, 120);
    if (
      !name ||
      !role ||
      object.deathDate ||
      /\b(?:deceased|in memoriam|passed away|died)\b/i.test(
        typeof object.description === "string" ? object.description : "",
      ) ||
      /\b(?:former|retired|late|deceased|memoriam|photographer|author|journalist)\b/i.test(
        role,
      ) ||
      /\b(?:software|web|application)\s+development\b/i.test(role) ||
      !/\b(?:owner|co[ -]?founder|founder|operator|operations|procurement|purchasing|facilities|president|ceo|chief executive|(?:director|head|manager|vp|president)\s+(?:of\s+)?development|(?:business|real estate)\s+development)\b/i.test(
        role,
      ) ||
      (object.worksFor && !ownOrg(object.worksFor)) ||
      (!linked.has(object) &&
        !ownOrg(object.worksFor) &&
        !ownOrg(object.memberOf))
    )
      continue;
    const ownPhone = phone(object.telephone);
    const ownEmail = email(object.email);
    const candidate = {
      name,
      role,
      phone:
        ownPhone && !organizationPhones.has(phoneKey(ownPhone))
          ? ownPhone
          : null,
      email:
        ownEmail && !organizationEmails.has(ownEmail.toLowerCase())
          ? ownEmail
          : null,
    };
    const personSocials = list(object.sameAs).flatMap((value) => {
      if (typeof value !== "string") return [];
      const checked = readSocialLinks([{ platform: "LINKEDIN", url: value }]);
      return checked?.[0] && /^\/in\//.test(new URL(checked[0].url).pathname)
        ? [checked[0]]
        : [];
    });
    if (!people.some((person) => person.name === name && person.role === role))
      people.push({
        ...candidate,
        ...(personSocials.length ? { socialLinks: personSocials } : {}),
      });
    if (people.length === 8) break;
  }
  return {
    identityMatches,
    businessName,
    phone: businessPhone,
    email: businessEmail,
    people,
    links,
    socialLinks,
    publishedWhatsAppNumbers: [...publishedWhatsAppNumbers],
    whatsappPhoneMatch,
  };
}

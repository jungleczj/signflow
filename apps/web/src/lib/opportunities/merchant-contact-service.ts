import { createHash } from "node:crypto";
import { matchMerchantPlace } from "./merchant-site-match";
import { inspectMerchantWebsite } from "./merchant-website-evidence";
import {
  readSocialLinks,
  type OpportunityContactCandidate,
} from "./contact-read-model";
import type {
  MerchantOpportunity,
  MerchantContactResult,
  MerchantSite,
  MerchantPlace,
} from "./merchant-contact-types";
type Dependencies = {
  now: () => Date;
  json: (
    url: string,
    body: string | undefined,
    signal: AbortSignal,
  ) => Promise<{ status: number; body: unknown }>;
  readWebsite: (
    url: string,
    signal: AbortSignal,
  ) => Promise<{
    state: "READY" | "UNAVAILABLE" | "ROBOTS_DENIED";
    html: string;
    url: string;
  }>;
  directory?: (
    sites: readonly MerchantSite[],
    signal: AbortSignal,
  ) => Promise<{
    places: readonly MerchantPlace[];
    completedSourceKeys: readonly string[];
  }>;
};

const sources = [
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
      "longitude",
    ],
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
      "longitude",
    ],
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
      "permit_class_mapped",
    ],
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
      "loc_zip",
    ],
  },
] as const;
const hash = (value: unknown) =>
  `sha256:${createHash("sha256").update(JSON.stringify(value)).digest("hex")}`;
const text = (value: unknown) =>
  typeof value === "string" ? value.trim().slice(0, 4000) : "";
const phone = (value: unknown) =>
  typeof value === "string" &&
  /^[+\d().\s-]{7,30}(?:\s*(?:x|ext\.?)\s*\d+)?$/i.test(value)
    ? value.trim()
    : null;
const email = (value: unknown) =>
  typeof value === "string" && /^[^\s@;]+@[^\s@;]+\.[^\s@;]+$/.test(value)
    ? value.trim()
    : null;

export async function enrichMerchantContacts(
  command: {
    opportunities: readonly MerchantOpportunity[];
    signal: AbortSignal;
  },
  dependencies: Dependencies,
): Promise<{ results: readonly MerchantContactResult[] }> {
  validate(command.opportunities);
  command.signal.throwIfAborted();
  const checkedAt = dependencies.now().toISOString();
  const empty = (
    item: MerchantOpportunity,
    state: MerchantContactResult["state"],
  ): MerchantContactResult => ({
    opportunityId: item.id,
    state,
    merchantName: null,
    website: null,
    contacts: [],
    contactEvidence: [],
    checkedAt,
    purchasingAuthority: "UNCONFIRMED",
  });
  const facts = new Map<string, Record<string, unknown>>(),
    failed = new Set<string>(),
    missing = new Set<string>();
  await Promise.all(
    sources.map(async (source) => {
      const ids = [
        ...new Set(
          command.opportunities.flatMap((item) =>
            item.evidence
              .filter((evidence) => evidence.sourceKey === source.key)
              .map((evidence) => evidence.recordId),
          ),
        ),
      ];
      if (!ids.length) return;
      const url = new URL(`${source.origin}/resource/${source.dataset}.json`);
      const where =
        source.id === "tax_location"
          ? `(${ids
              .map((id) => {
                const [taxpayer, location] = id.split(":");
                return `(tp_number='${taxpayer}' AND loc_number='${location}')`;
              })
              .join(" OR ")}) AND loc_city='AUSTIN' AND loc_state='TX'`
          : `${source.id} in (${ids.map((id) => `'${id}'`).join(",")})${source.id === "project_id" ? " AND permit_class_mapped='Commercial'" : ""}`;
      url.search = new URLSearchParams({
        $select: source.fields.join(","),
        $where: where,
        $limit: String(ids.length),
      }).toString();
      try {
        const response = await dependencies.json(
          url.href,
          undefined,
          command.signal,
        );
        if (
          response.status !== 200 ||
          !Array.isArray(response.body) ||
          response.body.length > 40
        )
          throw new Error("MERCHANT_SOURCE_UNAVAILABLE");
        for (const row of response.body) {
          if (!row || typeof row !== "object" || Array.isArray(row))
            throw new Error("MERCHANT_SOURCE_INVALID");
          const fields = row as Record<string, unknown>;
          const id =
            source.id === "tax_location"
              ? `${text(fields.tp_number)}:${text(fields.loc_number)}`
              : String(fields[source.id] ?? "");
          if (ids.includes(id))
            facts.set(`${source.key}:${id}`, row as Record<string, unknown>);
        }
        for (const id of ids)
          if (!facts.has(`${source.key}:${id}`))
            missing.add(`${source.key}:${id}`);
      } catch {
        command.signal.throwIfAborted();
        failed.add(source.key);
      }
    }),
  );
  const sites = new Map<string, MerchantSite>(),
    invalid = new Map<string, MerchantContactResult>();
  for (const item of command.opportunities) {
    if (
      item.evidence.some(
        (evidence) =>
          failed.has(evidence.sourceKey) ||
          missing.has(`${evidence.sourceKey}:${evidence.recordId}`),
      )
    ) {
      invalid.set(item.id, empty(item, "SOURCE_UNAVAILABLE"));
      continue;
    }
    let missingMetadata = false;
    const candidates = item.evidence.flatMap((evidence) => {
      const row = facts.get(`${evidence.sourceKey}:${evidence.recordId}`);
      if (!row) return [];
      const sign = evidence.sourceKey === sources[0].key;
      const tax = evidence.sourceKey === "texas.sales_tax_locations.austin";
      const occupancy =
        evidence.sourceKey === "austin.certificates_of_occupancy";
      const streetAddress = tax
        ? text(row.address_number) && text(row.address_text)
          ? `${text(row.address_number)} ${text(row.address_text)}`
          : ""
        : text(row[sign ? "permit_location_name" : "original_address1"]);
      if (
        (tax &&
          (!streetAddress ||
            !text(row.loc_name) ||
            !text(row.loc_city) ||
            !text(row.loc_state))) ||
        (occupancy &&
          (!streetAddress ||
            !text(row.original_city) ||
            !text(row.original_state) ||
            text(row.permit_class_mapped).toLowerCase() !== "commercial"))
      ) {
        missingMetadata = true;
        return [];
      }
      if (!/^\d+[A-Za-z]?(?:-\d+)?\s+/.test(streetAddress)) return [];
      return [
        {
          opportunityId: item.id,
          streetAddress,
          hints: tax
            ? [text(row.loc_name)]
            : [
                text(row[sign ? "permit_description" : "permit_location"]),
                ...(sign ? [] : [text(row.description)]),
              ].filter(Boolean),
          city: text(row[tax ? "loc_city" : sign ? "city" : "original_city"]),
          state: text(
            row[tax ? "loc_state" : sign ? "state" : "original_state"],
          ),
          postalCode: text(
            row[tax ? "loc_zip" : sign ? "zip_code" : "original_zip"],
          ),
        } satisfies MerchantSite,
      ];
    });
    if (missingMetadata) {
      invalid.set(item.id, empty(item, "SOURCE_UNAVAILABLE"));
      continue;
    }
    if (!candidates.length) {
      invalid.set(item.id, empty(item, "IDENTITY_UNKNOWN"));
      continue;
    }
    const locations = new Set(
      candidates.map((site) =>
        site.streetAddress
          .toUpperCase()
          .replace(/\b(?:STREET|ST)\b/g, "ST")
          .replace(/\b(?:ROAD|RD)\b/g, "RD")
          .replace(/\b(?:BOULEVARD|BLVD)\b/g, "BLVD")
          .replace(/[^A-Z0-9]/g, ""),
      ),
    );
    if (locations.size > 1) {
      invalid.set(item.id, empty(item, "AMBIGUOUS"));
      continue;
    }
    const site = {
      ...candidates[0]!,
      hints: candidates.flatMap((candidate) => candidate.hints),
    };
    if (
      site.state.toUpperCase() !== "TX" ||
      site.city.toUpperCase() !== "AUSTIN"
    ) {
      invalid.set(item.id, empty(item, "IDENTITY_UNKNOWN"));
      continue;
    }
    sites.set(item.id, site);
  }
  const houses = [
    ...new Set(
      [...sites.values()]
        .map((site) => /^\d+[A-Za-z]?(?:-\d+)?/.exec(site.streetAddress)?.[0])
        .filter((value): value is string => Boolean(value)),
    ),
  ];
  let places: readonly MerchantPlace[] = [];
  let completedSourceKeys: readonly string[] | undefined;
  if (dependencies.directory && sites.size) {
    const directory = await dependencies.directory(
      [...sites.values()],
      command.signal,
    );
    places = directory.places;
    completedSourceKeys = directory.completedSourceKeys;
  } else if (houses.length) {
    const query = `[out:json][timeout:12];nwr["name"]["addr:housenumber"~"^(${houses.join("|")})$"](30.0,-98.05,30.65,-97.4);out tags center 1000;`;
    try {
      const response = await dependencies.json(
        "https://maps.vk.com/osm/tools/overpass/api/interpreter",
        new URLSearchParams({ data: query }).toString(),
        command.signal,
      );
      const body = response.body as { elements?: unknown[]; remark?: string };
      if (
        response.status !== 200 ||
        !body ||
        body.remark ||
        !Array.isArray(body.elements) ||
        body.elements.length >= 1000
      )
        throw new Error("MERCHANT_DIRECTORY_UNAVAILABLE");
      const valid = (value: unknown): value is MerchantPlace =>
        Boolean(
          value &&
            typeof value === "object" &&
            ["node", "way", "relation"].includes(
              (value as MerchantPlace).type,
            ) &&
            Number.isSafeInteger((value as MerchantPlace).id) &&
            (value as MerchantPlace).tags &&
            Object.values((value as MerchantPlace).tags).every(
              (tag) => typeof tag === "string",
            ),
        );
      if (!body.elements.every(valid))
        throw new Error("MERCHANT_DIRECTORY_INVALID");
      places = body.elements;
    } catch {
      command.signal.throwIfAborted();
      for (const item of command.opportunities)
        if (sites.has(item.id))
          invalid.set(item.id, empty(item, "SOURCE_UNAVAILABLE"));
    }
  }
  const results: MerchantContactResult[] = [];
  // Limit website concurrency to two. Other source calls are bounded batches.
  let position = 0;
  const byId = new Map<string, MerchantContactResult>();
  await Promise.all(
    Array.from(
      { length: Math.min(2, command.opportunities.length) },
      async () => {
        while (position < command.opportunities.length) {
          const item = command.opportunities[position++]!;
          if (invalid.has(item.id)) {
            byId.set(item.id, invalid.get(item.id)!);
            continue;
          }
          const site = sites.get(item.id)!;
          const match = matchMerchantPlace(site, places);
          if (
            match.state !== "MATCHED" ||
            !match.place ||
            !match.merchantName
          ) {
            byId.set(
              item.id,
              empty(
                item,
                match.state === "AMBIGUOUS"
                  ? "AMBIGUOUS"
                  : match.state === "IDENTITY_UNKNOWN"
                    ? "IDENTITY_UNKNOWN"
                    : "NO_PUBLIC_MATCH",
              ),
            );
            continue;
          }
          const base = {
            ...empty(item, match.website ? "WEBSITE_ONLY" : "NO_PUBLIC_MATCH"),
            merchantName: match.merchantName,
            website: match.website ?? null,
            ...(completedSourceKeys ? { completedSourceKeys } : {}),
          };
          const contacts: OpportunityContactCandidate[] = [],
            evidence: OpportunityContactCandidate["provenance"][] = [];
          const osm = match.place.source ?? {
            sourceKey: "merchant.osm",
            recordId: `${match.place.type}:${match.place.id}`,
            url: `https://www.openstreetmap.org/${match.place.type}/${match.place.id}`,
            observedAt: checkedAt,
            rawHash: hash(match.place),
            license: "APPROVED" as const,
            licenseUrl: "https://opendatacommons.org/licenses/odbl/1.0/",
            attribution: "© OpenStreetMap contributors · ODbL",
          };
          const add = (
            proof: typeof osm | OpportunityContactCandidate["provenance"],
            name: string | null,
            role: string,
            contactPhone: string | null,
            contactEmail: string | null,
            kind: "PERSON" | "BUSINESS_CHANNEL",
            socialLinks?: OpportunityContactCandidate["socialLinks"],
            publishedWhatsAppNumbers?: readonly string[],
          ) => {
            if (!name && !contactPhone && !contactEmail && !socialLinks?.length)
              return;
            const fingerprint = hash([
              proof.sourceKey,
              proof.recordId,
              name,
              role,
              contactPhone,
              contactEmail,
              socialLinks,
              ...(publishedWhatsAppNumbers?.length
                ? [publishedWhatsAppNumbers]
                : []),
            ]).slice(-20);
            contacts.push({
              id: `${item.id}:merchant:${fingerprint}`,
              opportunityId: item.id,
              businessName: item.businessName,
              address: item.address,
              merchantName: match.merchantName,
              website:
                proof.sourceKey === "merchant.official_website"
                  ? new URL(proof.url).origin
                  : match.website,
              name,
              role,
              phone: contactPhone,
              email: contactEmail,
              contactKind: kind,
              purchasingAuthority: "UNCONFIRMED",
              status: "UNVERIFIED",
              permission: "PUBLIC_SOURCE",
              provenance: proof,
              ...(socialLinks?.length ? { socialLinks } : {}),
              ...(publishedWhatsAppNumbers?.length
                ? { publishedWhatsAppNumbers }
                : {}),
            });
            if (
              !evidence.some(
                (source) =>
                  source.url === proof.url && source.rawHash === proof.rawHash,
              )
            )
              evidence.push(proof);
          };
          const tags = match.place.tags;
          add(
            osm,
            null,
            "Business contact",
            phone(tags["contact:phone"] ?? tags.phone),
            email(tags["contact:email"] ?? tags.email),
            "BUSINESS_CHANNEL",
            readSocialLinks(match.place.socialLinks) ?? undefined,
          );
          if (match.place.person && osm.sourceKey === "merchant.tdlr_tabs")
            add(
              osm,
              match.place.person.name,
              match.place.person.role,
              match.place.person.phone,
              match.place.person.email,
              "PERSON",
            );
          let state = contacts.length
            ? ("BUSINESS_CHANNEL" as const)
            : base.state;
          if (match.website) {
            const websiteSignal = AbortSignal.any([
              command.signal,
              AbortSignal.timeout(6_000),
            ]);
            const pending = [match.website],
              seen = new Set<string>();
            for (
              let pageNumber = 0;
              pageNumber < 3 && pending.length;
              pageNumber++
            ) {
              const url = pending.shift()!;
              if (seen.has(url)) continue;
              seen.add(url);
              let page: Awaited<ReturnType<Dependencies["readWebsite"]>>;
              try {
                page = await dependencies.readWebsite(url, websiteSignal);
              } catch {
                command.signal.throwIfAborted();
                state = "SOURCE_UNAVAILABLE";
                break;
              }
              if (page.state !== "READY") {
                if (pageNumber === 0)
                  state =
                    page.state === "ROBOTS_DENIED"
                      ? "ROBOTS_DENIED"
                      : "SOURCE_UNAVAILABLE";
                continue;
              }
              const parsed = inspectMerchantWebsite(page.html, page.url, {
                merchantName: match.merchantName,
                streetAddress: site.streetAddress,
                city: site.city,
                postalCode: site.postalCode,
              });
              if (pageNumber === 0)
                pending.push(
                  ...parsed.links.filter((link) => !seen.has(link)).slice(0, 2),
                );
              if (!parsed.identityMatches) continue;
              const proof = {
                sourceKey: "merchant.official_website",
                recordId: hash(page.url),
                url: page.url,
                observedAt: checkedAt,
                rawHash: hash(page.html),
                license: "APPROVED" as const,
                licenseUrl: page.url,
                attribution: "Public business facts from the merchant website",
              };
              add(
                proof,
                null,
                "Business contact",
                parsed.phone,
                parsed.email,
                "BUSINESS_CHANNEL",
                parsed.socialLinks,
                parsed.publishedWhatsAppNumbers,
              );
              for (const person of parsed.people)
                add(
                  proof,
                  person.name,
                  person.role,
                  person.phone,
                  person.email,
                  "PERSON",
                  person.socialLinks,
                );
              state = contacts.some(
                (contact) =>
                  contact.contactKind === "PERSON" &&
                  (contact.phone || contact.email),
              )
                ? "RELEVANT_PERSON"
                : contacts.some(
                      (contact) =>
                        contact.phone ||
                        contact.email ||
                        contact.socialLinks?.length,
                    )
                  ? "BUSINESS_CHANNEL"
                  : "WEBSITE_ONLY";
            }
          }
          // Prefer first-party business channels over identical directory channels.
          const phoneKey = (value: string | null) =>
            value?.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
          const channels = contacts.filter(
            (contact) => contact.contactKind === "BUSINESS_CHANNEL",
          );
          const clean = contacts.map((contact) =>
            contact.contactKind === "PERSON"
              ? {
                  ...contact,
                  phone:
                    contact.phone &&
                    channels.some(
                      (channel) =>
                        phoneKey(channel.phone) === phoneKey(contact.phone),
                    )
                      ? null
                      : contact.phone,
                  email:
                    contact.email &&
                    channels.some(
                      (channel) =>
                        channel.email?.toLowerCase() ===
                        contact.email?.toLowerCase(),
                    )
                      ? null
                      : contact.email,
                }
              : contact,
          );
          const unique = clean.filter(
            (contact, index) =>
              !clean
                .slice(index + 1)
                .some(
                  (other) =>
                    other.name === contact.name &&
                    other.phone === contact.phone &&
                    other.email === contact.email &&
                    other.role === contact.role,
                ),
          );
          if (state !== "SOURCE_UNAVAILABLE" && state !== "ROBOTS_DENIED")
            state = unique.some(
              (contact) =>
                contact.contactKind === "PERSON" &&
                (contact.phone || contact.email),
            )
              ? "RELEVANT_PERSON"
              : unique.some(
                    (contact) =>
                      contact.phone ||
                      contact.email ||
                      contact.socialLinks?.length,
                  )
                ? "BUSINESS_CHANNEL"
                : base.state;
          byId.set(item.id, {
            ...base,
            state,
            contacts: unique,
            contactEvidence: evidence,
          });
        }
      },
    ),
  );
  for (const item of command.opportunities) results.push(byId.get(item.id)!);
  return { results };
}

function validate(items: readonly MerchantOpportunity[]) {
  if (!Array.isArray(items) || items.length > 20)
    throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
  const ids = new Set<string>(),
    organizations = new Set<string>(),
    records = new Set<string>();
  for (const item of items) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.id !== "string" ||
      !item.id.trim() ||
      item.id.length > 160 ||
      ids.has(item.id) ||
      typeof item.organizationId !== "string" ||
      !item.organizationId ||
      typeof item.businessName !== "string" ||
      item.businessName.length > 300 ||
      typeof item.address !== "string" ||
      item.address.length > 500 ||
      !Array.isArray(item.evidence) ||
      item.evidence.length > 8
    )
      throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
    ids.add(item.id);
    organizations.add(item.organizationId);
    for (const evidence of item.evidence) {
      if (
        !evidence ||
        typeof evidence.sourceKey !== "string" ||
        typeof evidence.recordId !== "string"
      )
        throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
      if (sources.some((source) => source.key === evidence.sourceKey)) {
        const validId =
          evidence.sourceKey === "texas.sales_tax_locations.austin"
            ? /^\d{1,20}:\d{1,20}$/.test(evidence.recordId)
            : /^\d{1,20}$/.test(evidence.recordId);
        if (!validId) throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
        records.add(`${evidence.sourceKey}:${evidence.recordId}`);
      }
    }
  }
  if (organizations.size > 1 || records.size > 40)
    throw new Error("MERCHANT_CONTACTS_INPUT_INVALID");
}

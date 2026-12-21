import { createHash } from "node:crypto";
import type { OpportunityContactCandidate } from "./contact-read-model";

export type PermitContactOpportunity = Readonly<{
  id: string;
  organizationId: string;
  businessName: string;
  address: string;
  evidence: readonly Readonly<{ sourceKey: string; recordId: string }>[];
}>;

type ContactEvidence = OpportunityContactCandidate["provenance"];
type LookupResult = Readonly<{
  opportunityId: string;
  contacts: readonly OpportunityContactCandidate[];
  contactEvidence: readonly ContactEvidence[];
  state: "FOUND" | "NOT_FOUND" | "UNSUPPORTED" | "SOURCE_UNAVAILABLE";
}>;

const sources = [
  {
    key: "austin.sign_banner_permits",
    dataset: "8wgz-z8nv",
    idField: "permit_id",
    fields: ["permit_id", "applicant_name", "applicant_organization"],
  },
  {
    key: "austin.construction_permits.commercial",
    dataset: "3syk-w9eu",
    idField: "project_id",
    fields: [
      "project_id",
      "applicant_full_name",
      "applicant_org",
      "applicant_phone",
      "contractor_full_name",
      "contractor_company_name",
      "contractor_trade",
      "contractor_phone",
    ],
  },
] as const;
type Source = (typeof sources)[number];
type SourceRows = ReadonlyMap<string, Readonly<Record<string, string | null>>>;

export async function lookupPermitContacts(
  command: {
    opportunities: readonly PermitContactOpportunity[];
    signal: AbortSignal;
  },
  dependencies: {
    request: (
      url: string,
      signal: AbortSignal,
    ) => Promise<{ status: number; body: unknown }>;
    now: () => Date;
  },
): Promise<{ results: readonly LookupResult[] }> {
  command.signal.throwIfAborted();
  validateOpportunities(command.opportunities);
  const observedAt = dependencies.now().toISOString();
  const batches = await Promise.all(
    sources.map(async (source) => {
      const ids = new Set(
        command.opportunities.flatMap((opportunity) =>
          opportunity.evidence
            .filter((evidence) => evidence.sourceKey === source.key)
            .map((evidence) => evidence.recordId),
        ),
      );
      if (!ids.size) return { source, rows: new Map() as SourceRows };
      const url = new URL(
        `https://data.austintexas.gov/resource/${source.dataset}.json`,
      );
      url.search = new URLSearchParams({
        $select: source.fields.join(","),
        $where: `${source.idField} in (${[...ids]
          .sort()
          .map((id) => `'${id}'`)
          .join(
            ",",
          )})${source.key === "austin.construction_permits.commercial" ? " AND permit_class_mapped='Commercial'" : ""}`,
        $limit: String(ids.size),
      }).toString();
      try {
        command.signal.throwIfAborted();
        const response = await dependencies.request(url.href, command.signal);
        command.signal.throwIfAborted();
        if (response.status < 200 || response.status >= 300)
          throw new Error("SOURCE_UNAVAILABLE");
        return { source, rows: readSourceRows(response.body, source, ids) };
      } catch {
        command.signal.throwIfAborted();
        return { source, rows: null };
      }
    }),
  );
  command.signal.throwIfAborted();
  return {
    results: command.opportunities.map((opportunity): LookupResult => {
      const contacts: OpportunityContactCandidate[] = [];
      const contactEvidence: ContactEvidence[] = [];
      let supported = false;
      let failed = false;
      for (const { source, rows } of batches) {
        const ids = new Set(
          opportunity.evidence
            .filter((item) => item.sourceKey === source.key)
            .map((item) => item.recordId),
        );
        if (!ids.size) continue;
        supported = true;
        if (!rows) {
          failed = true;
          continue;
        }
        for (const id of ids) {
          const row = rows.get(id);
          if (!row) continue;
          const provenance: ContactEvidence = {
            sourceKey: source.key,
            recordId: id,
            url: `https://data.austintexas.gov/resource/${source.dataset}.json?${source.idField}=${id}`,
            observedAt,
            rawHash: `sha256:${createHash("sha256").update(JSON.stringify(row)).digest("hex")}`,
            license: "PUBLIC_DOMAIN",
          };
          const projected = projectContacts(
            opportunity,
            source,
            id,
            row,
            provenance,
          );
          if (projected.length) {
            contacts.push(...projected);
            contactEvidence.push(provenance);
          }
        }
      }
      return {
        opportunityId: opportunity.id,
        contacts,
        contactEvidence,
        state: failed
          ? "SOURCE_UNAVAILABLE"
          : !supported
            ? "UNSUPPORTED"
            : contacts.length
              ? "FOUND"
              : "NOT_FOUND",
      };
    }),
  };
}

function validateOpportunities(
  opportunities: readonly PermitContactOpportunity[],
) {
  const invalid = () => {
    throw new Error("PERMIT_CONTACTS_INPUT_INVALID");
  };
  if (!Array.isArray(opportunities) || opportunities.length > 20) invalid();
  const ids = new Set<string>();
  const organizations = new Set<string>();
  const records = new Set<string>();
  for (const opportunity of opportunities) {
    if (
      !isObject(opportunity) ||
      !inputText(opportunity.id, 160) ||
      !inputText(opportunity.organizationId, 160) ||
      !inputText(opportunity.businessName, 200) ||
      !inputText(opportunity.address, 500) ||
      !Array.isArray(opportunity.evidence) ||
      opportunity.evidence.length > 8 ||
      ids.has(opportunity.id)
    )
      invalid();
    ids.add(opportunity.id);
    organizations.add(opportunity.organizationId);
    for (const evidence of opportunity.evidence) {
      if (
        !isObject(evidence) ||
        !inputText(evidence.sourceKey, 160) ||
        typeof evidence.recordId !== "string"
      )
        invalid();
      if (!sources.some((source) => source.key === evidence.sourceKey))
        continue;
      if (!/^\d{1,20}$/.test(evidence.recordId)) invalid();
      records.add(`${evidence.sourceKey}:${evidence.recordId}`);
    }
  }
  if (organizations.size > 1 || records.size > 40) invalid();
}

function readSourceRows(
  body: unknown,
  source: Source,
  ids: ReadonlySet<string>,
): SourceRows {
  if (!Array.isArray(body) || body.length > 40)
    throw new Error("SOURCE_SCHEMA_INVALID");
  const rows = new Map<string, Readonly<Record<string, string | null>>>();
  for (const value of body) {
    if (!isObject(value)) throw new Error("SOURCE_SCHEMA_INVALID");
    const rawId = value[source.idField];
    const id =
      typeof rawId === "number" && Number.isSafeInteger(rawId)
        ? String(rawId)
        : rawId;
    if (typeof id !== "string" || !/^\d{1,20}$/.test(id))
      throw new Error("SOURCE_SCHEMA_INVALID");
    if (!ids.has(id)) continue;
    if (rows.has(id)) throw new Error("SOURCE_SCHEMA_INVALID");
    const row: Record<string, string | null> = { [source.idField]: id };
    for (const field of source.fields) {
      if (field === source.idField) continue;
      const text = value[field];
      if (
        text !== null &&
        text !== undefined &&
        (typeof text !== "string" ||
          text.length > 500 ||
          /[\u0000-\u001f\u007f]/.test(text))
      )
        throw new Error("SOURCE_SCHEMA_INVALID");
      row[field] = typeof text === "string" ? text.trim() || null : null;
    }
    rows.set(id, row);
  }
  return rows;
}

function projectContacts(
  opportunity: PermitContactOpportunity,
  source: Source,
  recordId: string,
  row: Readonly<Record<string, string | null>>,
  provenance: ContactEvidence,
): OpportunityContactCandidate[] {
  const contacts: OpportunityContactCandidate[] = [];
  const add = (
    key: string,
    name: string | null,
    role: string,
    phone: string | null,
  ) => {
    if (!name && !phone) return;
    contacts.push({
      id: `${opportunity.id}:permit-contact:${source.key}:${recordId}:${key}`,
      opportunityId: opportunity.id,
      businessName: opportunity.businessName,
      address: opportunity.address,
      name,
      role,
      email: null,
      phone,
      status: "UNVERIFIED",
      permission: "PUBLIC_SOURCE",
      provenance,
    });
  };
  if (source.key === "austin.sign_banner_permits") {
    add("applicant", row.applicant_name ?? null, "Permit applicant", null);
    // Official metadata explicitly says this organization is not always tied
    // to the applicant. Keep the identities and the unknown relationship apart.
    add(
      "associated-organization",
      row.applicant_organization ?? null,
      "Associated organization (relationship unverified)",
      null,
    );
  } else {
    add(
      "applicant",
      row.applicant_full_name ?? row.applicant_org ?? null,
      ["Permit applicant", row.applicant_full_name ? row.applicant_org : null]
        .filter(Boolean)
        .join(" · "),
      validPhone(row.applicant_phone),
    );
    add(
      "contractor",
      row.contractor_full_name ?? row.contractor_company_name ?? null,
      [
        "Permit contractor",
        row.contractor_trade,
        row.contractor_full_name ? row.contractor_company_name : null,
      ]
        .filter(Boolean)
        .join(" · "),
      validPhone(row.contractor_phone),
    );
  }
  return contacts;
}

function validPhone(value: string | null | undefined): string | null {
  return value &&
    /^[+\d().\s-]{7,30}(?:\s*(?:x|ext\.?)\s*\d+)?$/i.test(value) &&
    value.replace(/\D/g, "").length >= 7
    ? value
    : null;
}

function inputText(value: unknown, max: number): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= max &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

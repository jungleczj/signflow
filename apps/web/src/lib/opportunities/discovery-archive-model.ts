import {
  readSocialLinks,
  isPrimaryApplicationVerification,
  matchesPrimaryApplicationEvidence,
  type PrimaryApplicationVerification,
  type OpportunityContactCandidate,
} from "./contact-read-model";
import type { OpportunityRecord } from "./read-model";
import {
  calculateOpportunityScore,
  phase1ScorePolicy,
} from "@signflow/opportunity-core/scoring";

export type DiscoveryStorefrontFacts = Readonly<{
  permitNumber: string | null;
  permitType: string | null;
  workClass: string | null;
  subType: string | null;
  description: string | null;
  city: string | null;
  stateCode: string | null;
  postalCode: string | null;
  postalStatus?: "UNKNOWN" | "VERIFIED" | "CONFLICT";
  postalNotes?: string | null;
  latitude: number | null;
  longitude: number | null;
  industryLabel: string | null;
  websiteUrl: string | null;
  expectedOpeningText: string | null;
  expectedOpeningSourceUrl: string | null;
  sourceAgency: string | null;
}>;

export type DiscoveryArchiveProvenance = Readonly<{
  sourceKey: string;
  recordId: string;
  url: string;
  observedAt: string;
  rawHash: string;
  permissionStatus: "PUBLIC_READ" | "APPROVED";
  permissionUrl: string;
}>;

type IdentityStatus = "UNKNOWN" | "CANDIDATE" | "VERIFIED" | "CONFLICT";
type SignCheckStatus =
  | "NOT_CHECKED"
  | "NO_MATCH_IN_SCOPE"
  | "MATCH_FOUND"
  | "AMBIGUOUS"
  | "SOURCE_UNAVAILABLE";
type ContactVerification =
  | PrimaryApplicationVerification
  | Readonly<{
      state: "CANDIDATE" | "VERIFIED_MULTI_SOURCE";
      independentIdentityChannels: number;
      independentContactChannels: number;
      score: number;
      ruleVersion: string;
      hasFirstPartyContact?: boolean;
      hasAuthoritativeGovernmentContact?: boolean;
      hasConflict?: boolean;
    }>;

export type DiscoveryArchiveContact = Readonly<{
  id: string | number;
  name: string | null;
  role: string | null;
  contactKind?: "PERSON" | "BUSINESS_CHANNEL";
  channel:
    | "PHONE"
    | "EMAIL"
    | "WEBSITE"
    | "FACEBOOK"
    | "INSTAGRAM"
    | "LINKEDIN"
    | "WHATSAPP"
    | "OTHER";
  contactValue: string;
  identityStatus: IdentityStatus;
  buyerAuthority: "UNKNOWN" | "CONFIRMED" | "DENIED";
  reachability: "UNKNOWN" | "VERIFIED" | "UNREACHABLE";
  permissionStatus: "PUBLIC_BUSINESS" | "REVIEW_REQUIRED" | "NOT_ALLOWED";
  suppressionStatus: "UNASSESSED" | "CLEAR" | "SUPPRESSED";
  verification?: ContactVerification;
  evidenceProvenance: readonly DiscoveryArchiveProvenance[];
}>;

export type DiscoveryArchiveItem = Readonly<{
  id: string | number;
  leadKey: string;
  organizationId: string;
  regionKey: string;
  businessName: string | null;
  address: string;
  unit: string | null;
  plannedUse: string;
  appliedOn: string;
  signCheckStatus: SignCheckStatus;
  signCheckedAt: string | null;
  signCheckEvidence: Readonly<Record<string, unknown>>;
  supplierSelection: "UNKNOWN" | "OPEN_CONFIRMED" | "SELECTED_CONFIRMED";
  identityStatus: IdentityStatus;
  qualificationVersion: string;
  renovationEvidence: DiscoveryArchiveProvenance &
    Readonly<{
      permitNumber?: string | null;
      recordStatus?: string | null;
    }>;
  contacts: readonly DiscoveryArchiveContact[];
  facts?: DiscoveryStorefrontFacts | null;
}>;

export type DiscoveryArchiveReadModel = Readonly<{
  regionKey: string;
  coverageStatus: string;
  checkedAt: string | null;
  items: readonly DiscoveryArchiveItem[];
  sourceStatus: readonly unknown[];
  matchingLeadCount?: number;
  itemsTruncated?: boolean;
}>;

export type DiscoveryArchiveOpportunity = OpportunityRecord &
  Readonly<{
    discovery: Readonly<{
      readOnly: true;
      facts?: DiscoveryStorefrontFacts | null;
      leadKey: string;
      regionKey: string;
      unit: string | null;
      plannedUse: string;
      identityStatus: IdentityStatus;
      supplierSelection: "UNKNOWN";
      qualificationVersion: string;
      renovationEvidence: DiscoveryArchiveProvenance;
      signCheck: Readonly<{
        status: SignCheckStatus | "STALE" | "NEEDS_REVIEW";
        reportedStatus: SignCheckStatus;
        checkedAt: string | null;
        evidence: Readonly<Record<string, unknown>>;
      }>;
    }>;
  }>;

export function projectDiscoveryArchive(
  input: unknown,
  scope: Readonly<{
    organizationId: string;
    regionKey: string;
    asOf: string;
    windowDays?: number;
  }>,
): readonly DiscoveryArchiveOpportunity[] {
  if (
    !object(input) ||
    !Array.isArray(input.items) ||
    !text(input.regionKey) ||
    !text(input.coverageStatus) ||
    !(
      instant(input.checkedAt) ||
      (input.checkedAt === null && input.items.length === 0)
    ) ||
    !Array.isArray(input.sourceStatus) ||
    !text(scope.organizationId) ||
    !text(scope.regionKey) ||
    !instant(scope.asOf) ||
    (scope.windowDays !== undefined &&
      (!Number.isInteger(scope.windowDays) ||
        scope.windowDays < 1 ||
        scope.windowDays > 30))
  )
    throw new Error("DISCOVERY_ARCHIVE_INVALID");
  if (
    input.regionKey !== scope.regionKey ||
    input.items.some(
      (row) =>
        !object(row) ||
        row.organizationId !== scope.organizationId ||
        row.regionKey !== scope.regionKey,
    )
  )
    throw new Error("DISCOVERY_ARCHIVE_SCOPE_MISMATCH");
  const asOf = Date.parse(scope.asOf);
  const through = scope.asOf.slice(0, 10);
  const since = new Date(
    Date.parse(`${through}T00:00:00Z`) - (scope.windowDays ?? 30) * 86400000,
  )
    .toISOString()
    .slice(0, 10);
  const results: DiscoveryArchiveOpportunity[] = [];
  const seen = new Set<string>();
  for (const value of input.items) {
    if (
      !object(value) ||
      !identifier(value.id) ||
      !text(value.leadKey) ||
      !text(value.address) ||
      !(value.unit === null || text(value.unit)) ||
      !(
        value.businessName === null || typeof value.businessName === "string"
      ) ||
      !text(value.qualificationVersion) ||
      !text(value.plannedUse) ||
      !identity(value.identityStatus) ||
      !dateOnly(value.appliedOn) ||
      value.appliedOn < since ||
      value.appliedOn > through ||
      !signStatus(value.signCheckStatus) ||
      !object(value.signCheckEvidence) ||
      !(value.signCheckedAt === null || instant(value.signCheckedAt)) ||
      !Array.isArray(value.contacts)
    )
      continue;
    const source = readProvenance(value.renovationEvidence, asOf);
    if (!source) continue;
    const facts = readStorefrontFacts(value.facts);
    const construction = archiveConstruction(value, facts, source);
    if (!construction) continue;
    const id = `discovery:${value.id}`;
    if (seen.has(id)) throw new Error("DISCOVERY_ARCHIVE_DUPLICATE_ID");
    seen.add(id);
    const checkedAt = value.signCheckedAt;
    const checkAge = checkedAt === null ? null : asOf - Date.parse(checkedAt);
    const signCheck = Object.freeze({
      status:
        value.signCheckStatus === "NOT_CHECKED"
          ? ("NOT_CHECKED" as const)
          : checkAge === null ||
              checkAge < 0 ||
              !Object.keys(value.signCheckEvidence).length
            ? ("NEEDS_REVIEW" as const)
            : checkAge > 86400000
              ? ("STALE" as const)
              : value.signCheckStatus,
      reportedStatus: value.signCheckStatus,
      checkedAt,
      evidence: Object.freeze(structuredClone(value.signCheckEvidence)),
    });
    const identifiedBusinessName =
      text(value.businessName) &&
      !/^(?:business not identified|unknown(?: business)?|unidentified(?: business)?|business unknown)$/i.test(
        value.businessName.trim(),
      )
        ? value.businessName
        : null;
    // Planned use labels the opportunity; it does not establish a merchant.
    const businessName = identifiedBusinessName ?? value.plannedUse.trim();
    const street =
      value.unit &&
      !new RegExp(
        `\\b(?:unit|suite|ste|#)\\s*${value.unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`,
        "i",
      ).test(value.address)
        ? `${value.address} · Unit ${value.unit}`
        : value.address;
    const locality =
      facts?.city && facts.stateCode
        ? `${facts.city}, ${facts.stateCode}${facts.postalCode ? ` ${facts.postalCode}` : ""}`
        : null;
    const address =
      locality &&
      !street
        .toLowerCase()
        .includes(
          `, ${facts!.city!.toLowerCase()}, ${facts!.stateCode!.toLowerCase()}`,
        )
        ? `${street}, ${locality}`
        : street;
    const contacts = value.contacts.flatMap((contact) => {
      const result = readArchiveContact(
        contact,
        {
          id,
          organizationId: scope.organizationId,
          displayName: businessName,
          businessName: identifiedBusinessName ?? "Business not identified",
          address,
          renovationEvidence: source,
        },
        asOf,
      );
      return result ? [result] : [];
    });
    const phoneReferences =
      scope.organizationId === "public"
        ? []
        : projectPhoneReferences(
            value.phoneReferences,
            { id, businessName, address, source, regionKey: scope.regionKey },
            contacts,
            asOf,
          );
    const sourceFacts = object(value.renovationEvidence)
      ? value.renovationEvidence
      : {};
    const evidence: OpportunityRecord["evidence"] = Object.freeze([
      Object.freeze({
        signalId: `discovery:${value.id}:renovation`,
        source: facts?.sourceAgency ?? source.sourceKey,
        sourceKey: source.sourceKey,
        recordId: source.recordId,
        observedAt: source.observedAt,
        publishedAt: value.appliedOn,
        permitNumber:
          facts?.permitNumber ??
          (text(sourceFacts.permitNumber) ? sourceFacts.permitNumber : null),
        recordStatus: text(sourceFacts.recordStatus)
          ? sourceFacts.recordStatus
          : "Source data did not provide",
        applicationDecision: "Application recorded; decision unconfirmed",
        url: source.url,
        rawHash: source.rawHash,
        // APPROVED is the legacy projection's read-permission label. The exact
        // source permission and policy URL are retained below; this is no claim
        // about copyright or permission to send outreach.
        license: "APPROVED" as const,
        licenseUrl: source.permissionUrl,
        sourcePermissionStatus: source.permissionStatus,
      }),
    ]);
    const score =
      construction === "TENANT_IMPROVEMENT" &&
      facts?.permitNumber &&
      facts.description &&
      facts.industryLabel
        ? calculateOpportunityScore(
            {
              // Score calendar dates without claiming a precise source event time.
              asOf: `${through}T00:00:00Z`,
              signals: [
                {
                  sourceKey: source.sourceKey,
                  signalType: "TENANT_IMPROVEMENT",
                  effectiveAt: `${value.appliedOn}T00:00:00Z`,
                },
              ],
              industryFit: true,
              multiLocation: false,
              inServiceRadius: false,
              hasWebsite: Boolean(facts.websiteUrl),
              hasPhone: contacts.some(
                (contact) =>
                  Boolean(contact.phone) &&
                  contact.discovery.reachability === "VERIFIED" &&
                  contact.discovery.suppressionStatus === "CLEAR",
              ),
              hasPublicBusinessEmail: contacts.some(
                (contact) =>
                  Boolean(contact.email) &&
                  contact.discovery.suppressionStatus === "CLEAR",
              ),
              // An older positive match still documents a filing. An older
              // negative search still needs a fresh check.
              signApplicationStatus:
                signCheck.status === "STALE" &&
                signCheck.reportedStatus === "MATCH_FOUND"
                  ? "MATCH_FOUND"
                  : signCheck.status,
              // Current archive proves renovation and sign-query scope. It
              // does not yet prove a non-exempt future sign installation.
              signageNeed: "UNKNOWN",
              applicantIsSignCompany: false,
              finalOrInstalled: false,
              permanentlyClosed: false,
              duplicate: false,
            },
            phase1ScorePolicy,
          )
        : null;
    results.push(
      Object.freeze({
        id,
        organizationId: scope.organizationId,
        businessName,
        address,
        signal:
          construction === "NEW_BUILDING"
            ? "New building"
            : "Tenant improvement",
        // A source DATE is kept as a nominal date, never a fabricated instant.
        signalDate: value.appliedOn,
        distance: null,
        score: score?.total ?? null,
        bucket: score?.bucket ?? "UNSCORED",
        scorePolicyVersion: score?.policyVersion ?? null,
        scoreBreakdown: score
          ? {
              intent: score.intent,
              timing: score.timing,
              fit: score.fit,
              reachability: score.reachability,
              corroboration: score.corroboration,
              penalty: score.penalties,
            }
          : null,
        sourceCount: 1,
        assigneeUserId: null,
        nextAction:
          signCheck.status === "STALE"
            ? "Recheck sign applications and verify supplier selection"
            : "Verify storefront, sign applications and supplier selection",
        nextActionDueAt: null,
        stage: "REVIEW",
        version: 1,
        latitude: facts?.latitude ?? null,
        longitude: facts?.longitude ?? null,
        evidence,
        contacts: Object.freeze(contacts),
        ...(phoneReferences.length
          ? { phoneReferences: Object.freeze(phoneReferences) }
          : {}),
        contactEvidence: Object.freeze([
          ...contacts.flatMap((contact) => contact.evidenceProvenance),
          ...phoneReferences.map((ref) => ref.provenance),
        ]),
        discovery: Object.freeze({
          readOnly: true,
          facts,
          leadKey: value.leadKey,
          regionKey: scope.regionKey,
          unit: value.unit,
          plannedUse: value.plannedUse,
          identityStatus: value.identityStatus,
          supplierSelection: "UNKNOWN",
          qualificationVersion: value.qualificationVersion,
          renovationEvidence: source,
          signCheck,
        }),
      }),
    );
  }
  return Object.freeze(results);
}

function projectPhoneReferences(
  input: unknown,
  parent: {
    id: string;
    businessName: string;
    address: string;
    source: DiscoveryArchiveProvenance;
    regionKey: string;
  },
  published: readonly OpportunityContactCandidate[],
  asOf: number,
): OpportunityContactCandidate[] {
  if (!Array.isArray(input)) return [];
  const numbers = new Set(
    published.map((c) => c.phone?.replace(/\D/g, "").slice(-10)),
  );
  const refs: OpportunityContactCandidate[] = [];
  for (const item of input) {
    if (
      !object(item) ||
      !identifier(item.id) ||
      `discovery:${item.leadId}` !== parent.id ||
      item.applicationRecordId !== parent.source.recordId ||
      item.use !== "REFERENCE_ONLY" ||
      item.suppressionStatus !== "CLEAR" ||
      !text(item.role) ||
      !text(item.phone) ||
      !/^\+?[0-9() .-]{10,30}$/.test(item.phone)
    )
      continue;
    const digits = item.phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
    if (
      !/^[2-9]\d{9}$/.test(digits) ||
      new Set(digits).size === 1 ||
      numbers.has(digits)
    )
      continue;
    const verification = {
      state: "PRIMARY_APPLICATION_RECORD",
      method: "PRIMARY_APPLICATION_RECORD",
      ruleVersion: "primary-application-record-v1",
      sourceRole: item.role,
      score: null,
      hasConflict: false,
      primaryRecord: item.primaryRecord,
    };
    if (!isPrimaryApplicationVerification(verification)) continue;
    const proof = verification.primaryRecord;
    if (Date.parse(proof.observedAt) > asOf) continue;
    if (proof.sourceKey === "TX-AUSTIN-PLAN-REVIEW") {
      if (
        parent.regionKey !== "US:TX:CITY:AUSTIN" ||
        parent.source.sourceKey !== proof.sourceKey ||
        proof.recordId !== parent.source.recordId ||
        !["PUBLIC_BUSINESS", "REVIEW_REQUIRED"].includes(
          String(item.permissionStatus),
        ) ||
        ![
          ["APPLICANT", "$.applicant_phone"],
          ["PROPERTY_OWNER", "$.owner_phone"],
          ["PERMIT_CONTACT", "$.other_phone"],
        ].some(
          ([role, key]) => role === item.role && key === proof.fieldSelector,
        )
      )
        continue;
    } else if (
      item.permissionStatus !== "PUBLIC_BUSINESS" ||
      (proof.sourceKey !== "contact:tdlr-tenant" &&
        proof.sourceKey !== parent.source.sourceKey)
    )
      continue;
    const provenance: ContactProvenance = {
      sourceKey: proof.sourceKey,
      recordId: proof.recordId,
      url: proof.url,
      observedAt: new Date(proof.observedAt).toISOString(),
      rawHash: proof.rawHash,
      license: "APPROVED",
      licenseUrl: proof.permissionUrl,
      sourcePermissionStatus: proof.permissionStatus,
    };
    numbers.add(digits);
    refs.push(
      Object.freeze({
        id: `${parent.id}:reference:${item.id}`,
        opportunityId: parent.id,
        businessName: parent.businessName,
        address: parent.address,
        name: null,
        email: null,
        phone: item.phone,
        role: item.role,
        referenceOnly: true as const,
        purchasingAuthority: "UNCONFIRMED" as const,
        status: "UNVERIFIED" as const,
        permission: "PUBLIC_SOURCE" as const,
        verification,
        provenance,
      }),
    );
  }
  return refs;
}

function readStorefrontFacts(value: unknown): DiscoveryStorefrontFacts | null {
  if (!object(value)) return null;
  const string = (key: string, max = 4000) =>
    typeof value[key] === "string" && value[key].trim()
      ? value[key].trim().slice(0, max)
      : null;
  const validCoordinates =
    typeof value.latitude === "number" &&
    typeof value.longitude === "number" &&
    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude) &&
    Math.abs(value.latitude) <= 90 &&
    Math.abs(value.longitude) <= 180;
  const openingSource = publicUrl(value.expectedOpeningSourceUrl)
    ? value.expectedOpeningSourceUrl
    : null;
  return Object.freeze({
    permitNumber: string("permitNumber", 120),
    permitType: string("permitType", 120),
    workClass: string("workClass", 120),
    subType: string("subType", 200),
    description: string("description", 6000),
    city: string("city", 120),
    stateCode:
      typeof value.stateCode === "string" && /^[A-Z]{2}$/.test(value.stateCode)
        ? value.stateCode
        : null,
    postalCode:
      typeof value.postalCode === "string" &&
      /^\d{5}(?:-\d{4})?$/.test(value.postalCode)
        ? value.postalCode
        : null,
    postalStatus: ["UNKNOWN", "VERIFIED", "CONFLICT"].includes(
      String(value.postalStatus),
    )
      ? (value.postalStatus as "UNKNOWN" | "VERIFIED" | "CONFLICT")
      : "UNKNOWN",
    postalNotes: string("postalNotes", 1000),
    latitude: validCoordinates ? (value.latitude as number) : null,
    longitude: validCoordinates ? (value.longitude as number) : null,
    industryLabel: string("industryLabel", 120),
    websiteUrl: publicUrl(value.websiteUrl) ? value.websiteUrl : null,
    expectedOpeningText: openingSource
      ? string("expectedOpeningText", 300)
      : null,
    expectedOpeningSourceUrl: openingSource,
    sourceAgency: string("sourceAgency", 200),
  });
}

export function archiveSignLabel(value: string): string {
  switch (value) {
    case "NO_MATCH_IN_SCOPE":
      return "No matching sign application in public data";
    case "MATCH_FOUND":
      return "Matching sign application found";
    case "NOT_CHECKED":
      return "Sign applications not checked";
    case "AMBIGUOUS":
      return "Sign application match is ambiguous";
    case "SOURCE_UNAVAILABLE":
      return "Sign application source unavailable";
    case "STALE":
      return "Sign application check is stale";
    case "NEEDS_REVIEW":
      return "Sign application check needs review";
    default:
      return "Sign application status unavailable";
  }
}

export function archiveIdentityLabel(value: string): string {
  switch (value) {
    case "VERIFIED":
      return "Business identity verified";
    case "CANDIDATE":
      return "Business identity is a candidate";
    case "CONFLICT":
      return "Business identity has conflicting evidence";
    default:
      return "Business identity not confirmed";
  }
}

export function archiveSupplierLabel(value: string): string {
  switch (value) {
    case "OPEN_CONFIRMED":
      return "Supplier selection open";
    case "SELECTED_CONFIRMED":
      return "Supplier already selected";
    default:
      return "Supplier selection unconfirmed";
  }
}

type ContactProvenance = OpportunityContactCandidate["provenance"] &
  Readonly<{
    sourcePermissionStatus: DiscoveryArchiveProvenance["permissionStatus"];
  }>;
type ArchiveContactCandidate = OpportunityContactCandidate &
  Readonly<{
    evidenceProvenance: readonly ContactProvenance[];
    discovery: Readonly<{
      identityStatus: "VERIFIED";
      buyerAuthority: DiscoveryArchiveContact["buyerAuthority"];
      reachability: DiscoveryArchiveContact["reachability"];
      suppressionStatus: DiscoveryArchiveContact["suppressionStatus"];
      verification: ContactVerification;
    }>;
  }>;

function readArchiveContact(
  value: unknown,
  parent: Readonly<{
    id: string;
    organizationId: string;
    displayName: string;
    businessName: string;
    address: string;
    renovationEvidence: DiscoveryArchiveProvenance;
  }>,
  asOf: number,
): ArchiveContactCandidate | null {
  if (
    !object(value) ||
    !identifier(value.id) ||
    value.identityStatus !== "VERIFIED" ||
    value.permissionStatus !== "PUBLIC_BUSINESS" ||
    !["UNKNOWN", "CONFIRMED", "DENIED"].includes(
      String(value.buyerAuthority),
    ) ||
    !["UNKNOWN", "VERIFIED", "UNREACHABLE"].includes(
      String(value.reachability),
    ) ||
    !["UNASSESSED", "CLEAR", "SUPPRESSED"].includes(
      String(value.suppressionStatus),
    ) ||
    !(value.name === null || text(value.name)) ||
    !(value.role === null || text(value.role)) ||
    !text(value.contactValue) ||
    !Array.isArray(value.evidenceProvenance)
  )
    return null;
  if (isPrimaryApplicationVerification(value.verification)) {
    const verification = value.verification;
    const proof = readProvenance(verification.primaryRecord, asOf);
    if (
      !proof ||
      parent.organizationId === "public" ||
      value.role !== verification.sourceRole ||
      !value.evidenceProvenance.some((source) =>
        matchesPrimaryApplicationEvidence(verification.primaryRecord, source),
      )
    )
      return null;
    const phone =
      value.channel === "PHONE" &&
      /^\+?[\d() .-]{7,30}$/.test(value.contactValue) &&
      /^\d{7,15}$/.test(value.contactValue.replace(/\D/g, ""))
        ? value.contactValue
        : null;
    const email =
      value.channel === "EMAIL" &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.contactValue)
        ? value.contactValue
        : null;
    if (!phone && !email) return null;
    const person =
      value.contactKind === "PERSON" ||
      (value.contactKind === undefined && value.name !== null);
    if (person && !value.name) return null;
    const provenance: ContactProvenance = Object.freeze({
      sourceKey: proof.sourceKey,
      recordId: proof.recordId,
      url: proof.url,
      observedAt: new Date(proof.observedAt).toISOString(),
      rawHash: proof.rawHash,
      license: "APPROVED",
      licenseUrl: proof.permissionUrl,
      sourcePermissionStatus: proof.permissionStatus,
    });
    const retainedVerification = Object.freeze({
      ...verification,
      primaryRecord: Object.freeze({ ...verification.primaryRecord }),
    });
    return Object.freeze({
      id: `${parent.id}:contact:${value.id}`,
      opportunityId: parent.id,
      businessName: parent.displayName,
      address: parent.address,
      name: person ? (value.name as string) : null,
      role: value.role as string,
      phone,
      email,
      contactKind: person ? "PERSON" : "BUSINESS_CHANNEL",
      merchantName: parent.businessName,
      purchasingAuthority: "UNCONFIRMED",
      status:
        value.suppressionStatus === "SUPPRESSED"
          ? "SUPPRESSED"
          : value.suppressionStatus === "CLEAR"
            ? "SOURCE_PROVIDED"
            : "UNVERIFIED",
      verification: retainedVerification,
      permission: "PUBLIC_SOURCE",
      provenance,
      evidenceProvenance: Object.freeze([provenance]),
      discovery: Object.freeze({
        identityStatus: "VERIFIED",
        buyerAuthority: "UNKNOWN",
        reachability: "UNKNOWN",
        suppressionStatus:
          value.suppressionStatus as DiscoveryArchiveContact["suppressionStatus"],
        verification: retainedVerification,
      }),
    });
  }
  if (!verified(value.verification)) return null;
  const verification = value.verification;
  const evidence = value.evidenceProvenance.flatMap((source) => {
    if (
      verification.ruleVersion === "contact-multisource-v2" &&
      object(source) &&
      source.claimType === "STORE_MATCH" &&
      source.firstParty === false
    ) {
      const match = readProvenance(source, asOf);
      // The exact parent application already remains in opportunity.evidence.
      // Its merchant name is neither personal identity nor a contact channel.
      if (
        match &&
        (
          [
            "sourceKey",
            "recordId",
            "url",
            "observedAt",
            "rawHash",
            "permissionStatus",
            "permissionUrl",
          ] as const
        ).every((key) => match[key] === parent.renovationEvidence[key])
      )
        return [];
    }
    return [
      readContactProvenance(
        source,
        asOf,
        verification.ruleVersion === "contact-multisource-v2",
      ),
    ];
  });
  if (evidence.some((source) => source === null)) return null;
  const sources = evidence.filter(
    (source): source is ContactProvenance => source !== null,
  );
  if (
    new Set(
      sources.map((source) => source.archiveSource?.key ?? source.sourceKey),
    ).size < 2 ||
    new Set(sources.map((source) => source.rawHash)).size < 2 ||
    new Set(sources.map((source) => new URL(source.url).origin)).size < 2
  )
    return null;
  // New catalog paths carry the DB's actual claim/family metadata. Do not let
  // two mirrors or two address-only pages stand in for verified contact values.
  if (sources.some((source) => source.sourceKey === "archive.catalog_source")) {
    if (sources.some((source) => !source.archiveSource)) return null;
    const families = new Map<string, string>();
    for (const source of sources) {
      const claim = source.archiveSource!;
      const key = JSON.stringify([claim.claimType, claim.independenceKey]);
      const current = families.get(key);
      if (!current || claim.sourceFamily < current)
        families.set(key, claim.sourceFamily);
    }
    const groups = (type: string) =>
      new Set(
        sources
          .filter((source) => source.archiveSource!.claimType === type)
          .map((source) =>
            families.get(
              JSON.stringify([type, source.archiveSource!.independenceKey]),
            ),
          ),
      );
    if (
      groups("IDENTITY").size < 2 ||
      groups("CONTACT_VALUE").size < 2 ||
      !sources.some(
        (source) =>
          source.archiveSource!.claimType === "CONTACT_VALUE" &&
          (source.archiveSource!.firstParty ||
            source.sourceKey === "archive.tdlr_tabs"),
      )
    )
      return null;
  }
  const phone =
    value.channel === "PHONE" &&
    /^\+?[\d() .-]{7,30}$/.test(value.contactValue) &&
    /^\d{7,15}$/.test(value.contactValue.replace(/\D/g, ""))
      ? value.contactValue
      : null;
  const email =
    value.channel === "EMAIL" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.contactValue)
      ? value.contactValue
      : null;
  const socialLinks = [
    "FACEBOOK",
    "INSTAGRAM",
    "LINKEDIN",
    "WHATSAPP",
  ].includes(String(value.channel))
    ? readSocialLinks([{ platform: value.channel, url: value.contactValue }])
    : undefined;
  if (!phone && !email && !socialLinks?.length) return null;
  const primary =
    sources.find((source) => source.sourceKey === "archive.tdlr_tabs") ??
    sources.find(
      (source) =>
        source.archiveSource?.firstParty &&
        source.archiveSource.claimType === "CONTACT_VALUE",
    ) ??
    sources[0];
  if (!primary) return null;
  const person =
    value.contactKind === "PERSON" ||
    (value.contactKind === undefined && value.name !== null);
  if (person && !value.name) return null;
  // TDLR tenant evidence does not establish an email address or a social profile.
  const provenance = phone
    ? primary
    : sources.find(
        (source) =>
          source.sourceKey === "archive.official_website" ||
          (source.archiveSource?.firstParty &&
            source.archiveSource.claimType === "CONTACT_VALUE"),
      );
  if (!provenance) return null;
  return Object.freeze({
    id: `${parent.id}:contact:${value.id}`,
    opportunityId: parent.id,
    businessName: parent.businessName,
    address: parent.address,
    name: person ? (value.name as string) : null,
    role:
      provenance.sourceKey === "archive.tdlr_tabs"
        ? "Project tenant · buyer unconfirmed"
        : ((value.role ?? "Business contact") as string),
    phone,
    email,
    ...(socialLinks?.length ? { socialLinks } : {}),
    contactKind: person ? "PERSON" : "BUSINESS_CHANNEL",
    merchantName: parent.businessName,
    purchasingAuthority: "UNCONFIRMED",
    status:
      value.suppressionStatus === "SUPPRESSED"
        ? "SUPPRESSED"
        : value.suppressionStatus === "CLEAR" &&
            value.verification.ruleVersion === "contact-multisource-v2"
          ? "SOURCE_PROVIDED"
          : "UNVERIFIED",
    verification: Object.freeze({ ...value.verification }),
    permission: "PUBLIC_SOURCE",
    provenance,
    evidenceProvenance: Object.freeze(sources),
    discovery: Object.freeze({
      identityStatus: "VERIFIED",
      buyerAuthority:
        value.buyerAuthority as DiscoveryArchiveContact["buyerAuthority"],
      reachability:
        value.reachability as DiscoveryArchiveContact["reachability"],
      suppressionStatus:
        value.suppressionStatus as DiscoveryArchiveContact["suppressionStatus"],
      verification: Object.freeze({ ...value.verification }),
    }),
  });
}

function readContactProvenance(
  value: unknown,
  asOf: number,
  allowCatalogSource = false,
): ContactProvenance | null {
  const source = readProvenance(value, asOf);
  if (!source) return null;
  const claim =
    object(value) &&
    /^contact:[a-z0-9][a-z0-9:._-]{0,159}$/.test(source.sourceKey) &&
    text(value.sourceFamily) &&
    text(value.independenceKey) &&
    typeof value.firstParty === "boolean" &&
    [
      "IDENTITY",
      "STORE_MATCH",
      "ROLE",
      "CONTACT_VALUE",
      "BUYER_AUTHORITY",
      "REACHABILITY",
    ].includes(String(value.claimType))
      ? Object.freeze({
          key: source.sourceKey,
          sourceFamily: value.sourceFamily,
          independenceKey: value.independenceKey,
          claimType: value.claimType as string,
          firstParty: value.firstParty,
        })
      : undefined;
  let sourceKey: string;
  if (
    source.sourceKey === "contact:tdlr-tenant" &&
    /^TABS\d{10}$/.test(source.recordId) &&
    source.url ===
      `https://www.tdlr.texas.gov/TABS/Projects/${source.recordId}` &&
    source.permissionUrl === source.url
  )
    sourceKey = "archive.tdlr_tabs";
  else if (
    source.sourceKey === "contact:merchant-website" &&
    new URL(source.permissionUrl).origin === new URL(source.url).origin
  )
    sourceKey = "archive.official_website";
  else if (
    source.sourceKey === "contact:whatsopening" &&
    source.url === `https://www.whatsopening.com/opening/${source.recordId}` &&
    /^[a-z0-9-]+$/.test(source.recordId) &&
    source.permissionUrl === source.url
  )
    sourceKey = "archive.opening_report";
  else if (
    source.sourceKey === "contact:roadtrippers" &&
    source.url ===
      `https://maps.roadtrippers.com/us/austin-tx/food-drink/${source.recordId}` &&
    /^[a-z0-9-]+$/.test(source.recordId) &&
    source.permissionUrl === source.url
  )
    sourceKey = "archive.business_directory";
  else if (
    allowCatalogSource &&
    claim &&
    (new URL(source.permissionUrl).origin === new URL(source.url).origin ||
      (source.sourceKey === "contact:overture-places" &&
        source.permissionUrl === "https://docs.overturemaps.org/attribution/" &&
        /^https:\/\/overturemaps-us-west-2\.s3\.amazonaws\.com\/release\/\d{4}-\d{2}-\d{2}\.\d+\/theme=places\/type=place\/[a-zA-Z0-9._-]+\.parquet$/.test(
          source.url,
        )))
  )
    sourceKey = "archive.catalog_source";
  else return null;
  return Object.freeze({
    sourceKey,
    recordId: source.recordId,
    url: source.url,
    // Postgres emits UTC offsets and microseconds. The shared Contacts contract
    // consumes canonical millisecond UTC; preserve the exact source in archive
    // records, while both contact and supporting evidence use the same instant.
    observedAt: new Date(source.observedAt).toISOString(),
    rawHash: source.rawHash,
    license: "APPROVED",
    licenseUrl: source.permissionUrl,
    sourcePermissionStatus: source.permissionStatus,
    ...(claim ? { archiveSource: claim } : {}),
  });
}

function readProvenance(
  value: unknown,
  asOf: number,
): DiscoveryArchiveProvenance | null {
  if (
    !object(value) ||
    !text(value.sourceKey) ||
    !text(value.recordId) ||
    !publicUrl(value.url) ||
    !publicUrl(value.permissionUrl) ||
    !instant(value.observedAt) ||
    Date.parse(value.observedAt) > asOf ||
    typeof value.rawHash !== "string" ||
    !/^sha256:[a-f0-9]{64}$/.test(value.rawHash) ||
    (value.permissionStatus !== "PUBLIC_READ" &&
      value.permissionStatus !== "APPROVED")
  )
    return null;
  return Object.freeze({
    sourceKey: value.sourceKey,
    recordId: value.recordId,
    url: value.url,
    observedAt: value.observedAt,
    rawHash: value.rawHash,
    permissionStatus: value.permissionStatus,
    permissionUrl: value.permissionUrl,
  });
}

function verified(
  value: unknown,
): value is ContactVerification & Readonly<{ state: "VERIFIED_MULTI_SOURCE" }> {
  return (
    object(value) &&
    value.state === "VERIFIED_MULTI_SOURCE" &&
    Number.isInteger(value.independentIdentityChannels) &&
    Number(value.independentIdentityChannels) >= 2 &&
    Number.isInteger(value.independentContactChannels) &&
    Number(value.independentContactChannels) >= 2 &&
    Number.isInteger(value.score) &&
    Number(value.score) >= 0 &&
    Number(value.score) <= 100 &&
    text(value.ruleVersion) &&
    (value.ruleVersion !== "contact-multisource-v2" ||
      (value.hasConflict === false &&
        (value.hasFirstPartyContact === true ||
          value.hasAuthoritativeGovernmentContact === true)))
  );
}

function publicUrl(value: unknown): value is string {
  if (!text(value) || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(url.hostname) &&
      !/(?:^|\.)(?:localhost|local|localdomain|internal|lan|home|corp|test)$/i.test(
        url.hostname,
      )
    );
  } catch {
    return false;
  }
}

function dateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function identifier(value: unknown): value is string | number {
  return (
    text(value) ||
    (typeof value === "number" && Number.isSafeInteger(value) && value > 0)
  );
}

function identity(value: unknown): value is IdentityStatus {
  return (
    typeof value === "string" &&
    ["UNKNOWN", "CANDIDATE", "VERIFIED", "CONFLICT"].includes(value)
  );
}

function signStatus(value: unknown): value is SignCheckStatus {
  return (
    typeof value === "string" &&
    [
      "NOT_CHECKED",
      "NO_MATCH_IN_SCOPE",
      "MATCH_FOUND",
      "AMBIGUOUS",
      "SOURCE_UNAVAILABLE",
    ].includes(value)
  );
}

function archiveConstruction(
  value: Record<string, unknown>,
  facts: DiscoveryStorefrontFacts | null,
  source: DiscoveryArchiveProvenance,
): "NEW_BUILDING" | "TENANT_IMPROVEMENT" | null {
  const fargoSource = "us-nd-fargo-commercial-plan-reviews";
  const fargoRule = "fargo-open-commercial-storefront-v2";
  const plannedUse = text(value.plannedUse) ? value.plannedUse.trim() : "";
  const fargo =
    source.sourceKey === fargoSource ||
    String(value.qualificationVersion).startsWith(
      "fargo-open-commercial-storefront-",
    );
  const declaredNewBuilding =
    source.recordId.endsWith("-NEWC") ||
    facts?.permitType === "New Building" ||
    facts?.workClass === "New Building" ||
    /\bbuilding\b/i.test(plannedUse);
  if (fargo && declaredNewBuilding) {
    // A NEWC record cannot fall through to the keyword-based renovation path.
    // This is the already reviewed source rule, not a global fitness allowlist.
    const use =
      /^New (fitness venue|retail store|restaurant|coffee shop) building$/i.exec(
        plannedUse,
      );
    const description = facts?.description?.replace(/\s+/g, " ") ?? "";
    if (
      value.qualificationVersion !== fargoRule ||
      value.regionKey !== "US:ND:CITY:FARGO" ||
      source.sourceKey !== fargoSource ||
      new URL(source.url).origin !== "https://permits.fargond.gov" ||
      !/^\d{4}-\d{4}-NEWC$/.test(source.recordId) ||
      facts?.permitNumber !== source.recordId ||
      facts.permitType !== "New Building" ||
      facts.workClass !== "New Building" ||
      !use ||
      /\b(?:residential|dwelling|apartment|warehouse|office|repair|shell)\b/i.test(
        description,
      ) ||
      /\b(?:no|not|without)\b.{0,80}\b(?:fitness|gym|basketball|retail|restaurant|coffee|cafe)\b/i.test(
        description,
      )
    )
      return null;
    const customerUse =
      use[1]!.toLowerCase() === "fitness venue"
        ? /\b(?:fitness|gym|basketball facility)\b/i
        : use[1]!.toLowerCase() === "coffee shop"
          ? /\b(?:coffee shop|cafe)\b/i
          : use[1]!.toLowerCase() === "restaurant"
            ? /\brestaurant\b/i
            : /\bretail(?: store| space)?\b/i;
    return customerUse.test(description) ? "NEW_BUILDING" : null;
  }
  return storefront(plannedUse) ? "TENANT_IMPROVEMENT" : null;
}

function storefront(value: unknown): value is string {
  return (
    text(value) &&
    /\b(?:restaurant|retail|storefront|coffee|caf[eé]|store|shop|salon|bakery|bar|brewery|market)\b/i.test(
      value,
    ) &&
    !/\b(?:residential|single.family|repair.only|office.only|shell.only)\b/i.test(
      value,
    )
  );
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 4096 &&
    !/[\u0000-\u001f\u007f]/.test(value)
  );
}

function instant(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(
      value,
    )
  )
    return false;
  const date = new Date(value);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 19) === value.slice(0, 19)
  );
}

/**
 * Parse the `api.read_discovery_archive_batch` envelope: an ordered array of
 * { regionKey, archive } pairs. The wrapper forwards each key verbatim to the
 * same per-region function, so order and one-to-one shape are part of the
 * contract. A malformed or reordered response is rejected rather than silently
 * mis-attributing a region's archive (which could mix suppression scopes).
 */
export function readDiscoveryArchiveBatch(
  input: unknown,
  expectedRegionKeys: readonly string[],
): readonly Readonly<{ regionKey: string; archive: unknown }>[] {
  if (!Array.isArray(input) || input.length !== expectedRegionKeys.length)
    throw new Error("DISCOVERY_ARCHIVE_BATCH_INVALID");
  return input.map((row, index) => {
    if (
      !object(row) ||
      row.regionKey !== expectedRegionKeys[index] ||
      !("archive" in row)
    )
      throw new Error("DISCOVERY_ARCHIVE_BATCH_SCOPE_MISMATCH");
    return Object.freeze({ regionKey: row.regionKey, archive: row.archive });
  });
}

import type { OpportunityRecord } from "./read-model";

export type PrimaryApplicationVerification = Readonly<{
  state: "PRIMARY_APPLICATION_RECORD";
  ruleVersion: "primary-application-record-v1";
  method: "PRIMARY_APPLICATION_RECORD";
  score: null;
  sourceRole: string;
  hasConflict: false;
  primaryRecord: Readonly<{
    sourceKey: string;
    recordId: string;
    url: string;
    observedAt: string;
    rawHash: string;
    permissionStatus: "PUBLIC_READ" | "APPROVED";
    permissionUrl: string;
    fieldSelector: string;
  }>;
}>;

export type OpportunityContactCandidate = {
  id: string;
  opportunityId: string;
  businessName: string;
  address: string;
  name: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  referenceOnly?: true;
  /** Literal declarations from the identity-matched merchant website. */
  publishedWhatsAppNumbers?: readonly string[];
  socialLinks?: readonly Readonly<{
    platform:
      | "FACEBOOK"
      | "INSTAGRAM"
      | "LINKEDIN"
      | "WHATSAPP"
      | "YOUTUBE"
      | "TIKTOK"
      | "X";
    url: string;
  }>[];
  status: "SOURCE_PROVIDED" | "UNVERIFIED" | "SUPPRESSED";
  permission: "PUBLIC_SOURCE" | "ORG_PROVIDED" | "UNKNOWN";
  merchantName?: string;
  website?: string;
  contactKind?: "PERSON" | "BUSINESS_CHANNEL";
  purchasingAuthority?: "UNCONFIRMED";
  verification?:
    | PrimaryApplicationVerification
    | Readonly<{
        state: "VERIFIED_MULTI_SOURCE";
        independentIdentityChannels: number;
        independentContactChannels: number;
        score: number;
        ruleVersion: string;
      }>;
  provenance: {
    sourceKey: string;
    recordId: string;
    url: string;
    observedAt: string;
    rawHash: string;
    license: "PUBLIC_DOMAIN" | "APPROVED";
    licenseUrl?: string | null;
    attribution?: string;
    sourcePermissionStatus?: "PUBLIC_READ" | "APPROVED";
    archiveSource?: Readonly<{
      key: string;
      sourceFamily: string;
      independenceKey: string;
      claimType: string;
      firstParty: boolean;
    }>;
  };
};

type ContactSourceRecord = Omit<OpportunityRecord, "contacts"> & {
  contacts?: readonly unknown[];
};

export function mergeContactCandidates(
  current: readonly OpportunityContactCandidate[],
  incoming: readonly OpportunityContactCandidate[],
  sourceKeys: readonly string[],
): readonly OpportunityContactCandidate[] {
  const suppressed = new Set(
    current
      .filter((contact) => contact.status === "SUPPRESSED")
      .map((contact) => contact.id),
  );
  const incomingIds = new Set(incoming.map((contact) => contact.id));
  const phoneKey = (value: string | null) =>
    value
      ?.split(/\b(?:ext|x)\.?\s*/i)[0]
      ?.replace(/\D/g, "")
      .replace(/^1(?=\d{10}$)/, "");
  const blocked = current.filter((contact) => contact.status === "SUPPRESSED");
  const isBlocked = (contact: OpportunityContactCandidate) =>
    suppressed.has(contact.id) ||
    blocked.some(
      (previous) =>
        previous.opportunityId === contact.opportunityId &&
        ((contact.phone &&
          previous.phone &&
          phoneKey(contact.phone) === phoneKey(previous.phone)) ||
          (contact.email &&
            previous.email &&
            contact.email.trim().toLowerCase() ===
              previous.email.trim().toLowerCase()) ||
          contact.socialLinks?.some((link) =>
            previous.socialLinks?.some(
              (old) =>
                link.platform === old.platform &&
                socialDestinationKey(link.url) ===
                  socialDestinationKey(old.url),
            ),
          )),
    );
  return [
    ...current.filter(
      (contact) =>
        !sourceKeys.includes(contact.provenance.sourceKey) ||
        (contact.status === "SUPPRESSED" && !incomingIds.has(contact.id)),
    ),
    ...incoming.map((contact) =>
      isBlocked(contact)
        ? { ...contact, status: "SUPPRESSED" as const }
        : contact,
    ),
  ];
}

export function readOpportunityContacts(
  records: readonly ContactSourceRecord[],
): readonly OpportunityContactCandidate[] {
  // This projection has no cross-tenant contact identity. Never join a mixed
  // workspace batch or borrow another opportunity's supporting evidence.
  if (new Set(records.map((record) => record.organizationId)).size > 1) {
    return Object.freeze([]);
  }
  const contacts: OpportunityContactCandidate[] = [];
  for (const record of records) {
    if (!nonBlank(record.organizationId) || !Array.isArray(record.contacts))
      continue;
    for (const value of record.contacts) {
      const contact = readContact(value, record);
      if (contact) contacts.push(contact);
    }
  }
  return Object.freeze(contacts);
}

// Only the browsing and export surfaces opt into permission-checked phone references.
export function readDiscoveryContacts(records: readonly OpportunityRecord[]) {
  return readOpportunityContacts(
    records.map((record) => {
      if (!record.phoneReferences?.length || record.organizationId === "public")
        return record;
      const references = record.phoneReferences.filter(
        (ref) =>
          ref.referenceOnly === true &&
          ref.status === "UNVERIFIED" &&
          ref.verification?.state === "PRIMARY_APPLICATION_RECORD" &&
          ref.opportunityId === record.id &&
          ref.phone &&
          !ref.name &&
          !ref.email,
      );
      return {
        ...record,
        contacts: [...(record.contacts ?? []), ...references],
      };
    }),
  );
}

function readContact(
  value: unknown,
  record: ContactSourceRecord,
): OpportunityContactCandidate | null {
  if (
    !isObject(value) ||
    !nonBlank(value.id) ||
    value.opportunityId !== record.id
  )
    return null;
  if (
    value.organizationId !== undefined &&
    value.organizationId !== record.organizationId
  )
    return null;
  if (
    value.businessName !== undefined &&
    value.businessName !== record.businessName
  )
    return null;
  if (value.address !== undefined && value.address !== record.address)
    return null;
  if (!isStatus(value.status) || !isPermission(value.permission)) return null;

  const name = nullableText(value.name);
  const role = nullableText(value.role);
  const email = nullableText(value.email);
  const phone = nullableText(value.phone);
  const socialLinks = readSocialLinks(value.socialLinks);
  if (socialLinks === null) return null;
  const printedWhatsApp = value.publishedWhatsAppNumbers;
  if (
    printedWhatsApp !== undefined &&
    (!Array.isArray(printedWhatsApp) ||
      printedWhatsApp.length > 14 ||
      !printedWhatsApp.every(
        (number) =>
          typeof number === "string" && /^\+?[\d ()\-.]{10,30}$/.test(number),
      ))
  )
    return null;
  if (
    socialLinks?.length &&
    !phone &&
    !email &&
    value.contactKind !== "BUSINESS_CHANNEL"
  )
    return null;
  if ([name, role, email, phone].some((field) => field === undefined))
    return null;
  if (!name && !email && !phone && !socialLinks?.length) return null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;

  const source = value.provenance;
  if (
    !isObject(source) ||
    !nonBlank(source.sourceKey) ||
    !nonBlank(source.recordId) ||
    !nonBlank(source.rawHash)
  )
    return null;
  if (
    source.sourceKey === "cms.nppes.organizations" &&
    (value.name !== null ||
      value.email !== null ||
      role !== "Organization office" ||
      value.status !== "UNVERIFIED" ||
      value.permission !== "PUBLIC_SOURCE" ||
      !phone)
  )
    return null;
  if (!isSourceUrl(source.url) || !isObservedAt(source.observedAt)) return null;
  if (source.license !== "PUBLIC_DOMAIN" && source.license !== "APPROVED")
    return null;
  const merchantSource = source.sourceKey.startsWith("merchant.");
  const primaryVerification = isPrimaryApplicationVerification(
    value.verification,
  )
    ? value.verification
    : null;
  const primarySource = primaryVerification !== null;
  if (
    (primarySource || primarySourceKeys.has(source.sourceKey)) &&
    (!primaryVerification ||
      record.organizationId === "public" ||
      value.permission !== "PUBLIC_SOURCE" ||
      !role ||
      role !== primaryVerification.sourceRole ||
      (!phone && !email) ||
      (phone &&
        (!/^\+?[\d() .-]{7,30}$/.test(phone) ||
          !/^\d{7,15}$/.test(phone.replace(/\D/g, "")))) ||
      Boolean(socialLinks?.length) ||
      !matchesPrimaryApplicationEvidence(
        primaryVerification.primaryRecord,
        source,
      ) ||
      !(record.contactEvidence ?? []).some((item) =>
        matchesPrimaryApplicationEvidence(
          primaryVerification.primaryRecord,
          item,
        ),
      ))
  )
    return null;
  const archiveSource =
    source.sourceKey.startsWith("archive.") || primarySource;
  if (archiveSource && !isApprovedContactEvidence(source)) return null;
  if (
    source.sourceKey === "archive.catalog_source" &&
    (!isObject(value.verification) ||
      value.verification.ruleVersion !== "contact-multisource-v2" ||
      value.verification.state !== "VERIFIED_MULTI_SOURCE" ||
      value.verification.hasConflict !== false ||
      (value.verification.hasFirstPartyContact !== true &&
        value.verification.hasAuthoritativeGovernmentContact !== true))
  )
    return null;
  const merchant = merchantSource ? readMerchantFields(value, source) : null;
  if (merchantSource && !merchant) return null;
  if (
    printedWhatsApp !== undefined &&
    source.sourceKey !== "merchant.official_website"
  )
    return null;
  if (municipalSources[source.sourceKey]) {
    const sign = source.sourceKey === "austin.sign_banner_permits";
    if (
      email ||
      (sign && phone) ||
      !["UNVERIFIED", "SUPPRESSED"].includes(value.status) ||
      value.permission !== "PUBLIC_SOURCE" ||
      !role ||
      (sign
        ? role !== "Permit applicant" &&
          role !== "Associated organization (relationship unverified)"
        : !/^(?:Permit applicant|Permit contractor)(?:$| · )/.test(role)) ||
      !record.evidence.some(
        (item) =>
          item.sourceKey === source.sourceKey &&
          item.recordId === source.recordId,
      )
    )
      return null;
  }
  const observedAt = source.observedAt;
  const independentEvidence = (record.contactEvidence ?? []).filter(
    isApprovedContactEvidence,
  );
  const evidence = (
    merchantSource
      ? independentEvidence
      : [...record.evidence, ...independentEvidence]
  ).find(
    (item) =>
      item.sourceKey === source.sourceKey &&
      item.recordId === source.recordId &&
      item.rawHash === source.rawHash &&
      item.license === source.license &&
      (source.sourceKey !== "archive.catalog_source" ||
        sameArchiveSource(
          source.archiveSource,
          "archiveSource" in item ? item.archiveSource : undefined,
        )) &&
      Date.parse(item.observedAt) === Date.parse(observedAt) &&
      (!merchantSource ||
        (item.observedAt === observedAt &&
          item.licenseUrl === source.licenseUrl &&
          "attribution" in item &&
          item.attribution === source.attribution)) &&
      (item.url === source.url ||
        ("apiUrl" in item && item.apiUrl === source.url)),
  );
  if (!evidence) return null;

  const provenance: OpportunityContactCandidate["provenance"] = {
    sourceKey: source.sourceKey,
    recordId: source.recordId,
    url: source.url,
    observedAt: source.observedAt,
    rawHash: source.rawHash,
    license: source.license,
    ...(merchant &&
    typeof source.licenseUrl === "string" &&
    typeof source.attribution === "string"
      ? { licenseUrl: source.licenseUrl, attribution: source.attribution }
      : {}),
    ...(archiveSource
      ? {
          licenseUrl: String(source.licenseUrl),
          sourcePermissionStatus: source.sourcePermissionStatus as
            | "PUBLIC_READ"
            | "APPROVED",
          ...(isObject(source.archiveSource)
            ? {
                archiveSource: source.archiveSource as NonNullable<
                  OpportunityContactCandidate["provenance"]["archiveSource"]
                >,
              }
            : {}),
        }
      : {}),
  };

  return Object.freeze({
    id: value.id,
    ...(value.referenceOnly === true &&
    primarySource &&
    value.status === "UNVERIFIED"
      ? {
          referenceOnly: true as const,
          purchasingAuthority: "UNCONFIRMED" as const,
        }
      : {}),
    opportunityId: record.id,
    businessName: record.businessName,
    address: record.address,
    name: name ?? null,
    role: role ?? null,
    email: email ?? null,
    phone: phone ?? null,
    ...(socialLinks ? { socialLinks } : {}),
    ...(Array.isArray(printedWhatsApp)
      ? {
          publishedWhatsAppNumbers: Object.freeze([
            ...printedWhatsApp,
          ] as string[]),
        }
      : {}),
    status: value.status,
    // This is permission to read source data, never consent to send outreach.
    permission: value.permission,
    ...(merchant ?? {}),
    ...(archiveSource &&
    (value.contactKind === "PERSON" || value.contactKind === "BUSINESS_CHANNEL")
      ? {
          contactKind: value.contactKind,
          merchantName: nonBlank(value.merchantName)
            ? value.merchantName
            : record.businessName,
          purchasingAuthority: "UNCONFIRMED" as const,
          ...(isPublicWebsite(value.website) ? { website: value.website } : {}),
        }
      : {}),
    ...(archiveSource &&
    isObject(value.verification) &&
    (primarySource ||
      (value.verification.state === "VERIFIED_MULTI_SOURCE" &&
        Number.isInteger(value.verification.independentIdentityChannels) &&
        Number(value.verification.independentIdentityChannels) >= 2 &&
        Number.isInteger(value.verification.independentContactChannels) &&
        Number(value.verification.independentContactChannels) >= 2 &&
        Number.isInteger(value.verification.score) &&
        Number(value.verification.score) >= 0 &&
        Number(value.verification.score) <= 100 &&
        nonBlank(value.verification.ruleVersion)))
      ? {
          verification:
            value.verification as OpportunityContactCandidate["verification"],
        }
      : {}),
    provenance: Object.freeze(provenance),
  });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const primarySourceKeys = new Set([
  "TX-AUSTIN-PLAN-REVIEW",
  "contact:tdlr-tenant",
  "us-nd-fargo-commercial-plan-reviews",
  "us-la-new-orleans-submitted-building",
  "us-ny-nyc-dob-now-job-application-filings",
  "us-il-chicago-issued-permits",
  "WA-SEATTLE-BUILDING-PERMITS",
]);

function officialPrimaryRecord(value: unknown): boolean {
  if (
    !isObject(value) ||
    !nonBlank(value.sourceKey) ||
    !primarySourceKeys.has(value.sourceKey) ||
    !nonBlank(value.recordId) ||
    !isPublicWebsite(value.url) ||
    !isPublicWebsite(value.permissionUrl) ||
    !["PUBLIC_READ", "APPROVED"].includes(String(value.permissionStatus)) ||
    typeof value.rawHash !== "string" ||
    !/^sha256:[a-f0-9]{64}$/.test(value.rawHash) ||
    typeof value.observedAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|\+00:00)$/.test(
      value.observedAt,
    ) ||
    !Number.isFinite(Date.parse(value.observedAt))
  )
    return false;
  const url = new URL(value.url);
  if (value.sourceKey === "TX-AUSTIN-PLAN-REVIEW") {
    return (
      /^\d{1,20}$/.test(value.recordId) &&
      value.permissionUrl === "https://data.austintexas.gov/d/n8ck-xkda" &&
      value.url ===
        `https://abc.austintexas.gov/web/permit/public-search-other?t_detail=1&t_selected_folderrsn=${value.recordId}`
    );
  }
  // Fargo publishes the license on the city site and serves permits on a subdomain.
  const fargoTerms =
    value.sourceKey === "us-nd-fargo-commercial-plan-reviews" &&
    value.permissionUrl === "https://www.fargond.gov/terms-of-use";
  if (
    url.hash ||
    (!fargoTerms && new URL(value.permissionUrl).origin !== url.origin)
  )
    return false;
  switch (value.sourceKey) {
    case "contact:tdlr-tenant":
      return (
        /^TABS\d{10}$/.test(value.recordId) &&
        url.origin === "https://www.tdlr.texas.gov" &&
        url.pathname === `/TABS/Projects/${value.recordId}` &&
        !url.search
      );
    case "us-nd-fargo-commercial-plan-reviews":
      return (
        url.origin === "https://permits.fargond.gov" &&
        url.pathname === "/PrmtView.aspx" &&
        /^[A-Za-z0-9_-]+$/.test(url.searchParams.get("ref") ?? "")
      );
    case "us-la-new-orleans-submitted-building":
      return (
        url.origin === "https://onestopapp.nola.gov" &&
        /^\/(?:PrmtView|LicView)\.aspx$/.test(url.pathname) &&
        /^[A-Za-z0-9_-]+$/.test(url.searchParams.get("ref") ?? "")
      );
    case "us-ny-nyc-dob-now-job-application-filings":
      return (
        url.origin === "https://data.cityofnewyork.us" &&
        url.pathname === "/resource/w9ak-ipjd.json"
      );
    case "us-il-chicago-issued-permits":
      return (
        url.origin === "https://data.cityofchicago.org" &&
        url.pathname === "/resource/ydr8-5enu.json"
      );
    case "WA-SEATTLE-BUILDING-PERMITS":
      return (
        url.origin === "https://data.seattle.gov" &&
        url.pathname === "/resource/76t5-zqzr.json"
      );
    default:
      return false;
  }
}

export function isPrimaryApplicationVerification(
  value: unknown,
): value is PrimaryApplicationVerification {
  return (
    isObject(value) &&
    value.state === "PRIMARY_APPLICATION_RECORD" &&
    value.ruleVersion === "primary-application-record-v1" &&
    value.method === "PRIMARY_APPLICATION_RECORD" &&
    value.score === null &&
    value.independentIdentityChannels === undefined &&
    value.independentContactChannels === undefined &&
    value.hasConflict === false &&
    nonBlank(value.sourceRole) &&
    value.sourceRole.length <= 300 &&
    !/[\u0000-\u001f\u007f]/.test(value.sourceRole) &&
    officialPrimaryRecord(value.primaryRecord) &&
    isObject(value.primaryRecord) &&
    nonBlank(value.primaryRecord.fieldSelector) &&
    value.primaryRecord.fieldSelector.length <= 4000 &&
    !/[\u0000-\u001f\u007f]/.test(value.primaryRecord.fieldSelector)
  );
}

export function matchesPrimaryApplicationEvidence(
  primary: PrimaryApplicationVerification["primaryRecord"],
  evidence: unknown,
): boolean {
  if (!officialPrimaryRecord(primary) || !isObject(evidence)) return false;
  const permission =
    evidence.permissionStatus ?? evidence.sourcePermissionStatus;
  const permissionUrl = evidence.permissionUrl ?? evidence.licenseUrl;
  return (
    ["sourceKey", "recordId", "url", "rawHash"].every(
      (key) => evidence[key] === primary[key as keyof typeof primary],
    ) &&
    typeof evidence.observedAt === "string" &&
    Date.parse(evidence.observedAt) === Date.parse(primary.observedAt) &&
    permission === primary.permissionStatus &&
    permissionUrl === primary.permissionUrl &&
    (evidence.fieldSelector === undefined ||
      evidence.fieldSelector === primary.fieldSelector) &&
    (evidence.license === undefined || evidence.license === "APPROVED")
  );
}

function sameArchiveSource(left: unknown, right: unknown): boolean {
  if (!isObject(left) || !isObject(right)) return false;
  return [
    "key",
    "sourceFamily",
    "independenceKey",
    "claimType",
    "firstParty",
  ].every((key) => left[key] === right[key]);
}

type SocialLink = NonNullable<
  OpportunityContactCandidate["socialLinks"]
>[number];

export function readSocialLinks(
  value: unknown,
): readonly SocialLink[] | undefined | null {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > 14) return null;
  const result: SocialLink[] = [];
  for (const item of value) {
    if (
      !isObject(item) ||
      typeof item.platform !== "string" ||
      typeof item.url !== "string" ||
      !isPublicWebsite(item.url)
    )
      return null;
    const url = new URL(item.url);
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname.replace(/\/$/, "");
    const routes: Record<string, boolean> = {
      FACEBOOK:
        ["facebook.com", "m.facebook.com", "fb.com"].includes(host) &&
        (/^\/(?!profile\.php$|share(?:r)?(?:\/|\.|$)|login|dialog|plugins|watch|reel|groups|events|help)[A-Za-z0-9._-]+$/i.test(
          path,
        ) ||
          /^\/(?:pages|people)\/[A-Za-z0-9._-]+\/\d+$/.test(path) ||
          (path === "/profile.php" && /^\?id=\d+$/.test(url.search))),
      INSTAGRAM:
        host === "instagram.com" &&
        /^\/(?!p$|reels?$|stories$|explore$|accounts$|direct$)[A-Za-z0-9._]+$/.test(
          path,
        ),
      LINKEDIN:
        host === "linkedin.com" &&
        /^\/(?:in|company|school|showcase)\/[A-Za-z0-9_%.-]+$/.test(path),
      WHATSAPP:
        (host === "wa.me" && /^\/\d{7,15}$/.test(path)) ||
        (host === "api.whatsapp.com" &&
          path === "/send" &&
          /^\?phone=\d{7,15}$/.test(url.search)),
      YOUTUBE:
        host === "youtube.com" &&
        /^\/(?:@[A-Za-z0-9._-]+|(?:channel|c|user)\/[A-Za-z0-9._-]+)$/.test(
          path,
        ),
      TIKTOK: host === "tiktok.com" && /^\/@[A-Za-z0-9._]+$/.test(path),
      X:
        ["x.com", "twitter.com"].includes(host) &&
        /^\/(?!intent$|share$|search$|i$|home$|login$|compose$|hashtag$)[A-Za-z0-9_]{1,15}$/.test(
          path,
        ),
    };
    if (
      !routes[item.platform] ||
      url.hash ||
      (url.search &&
        !(
          (item.platform === "FACEBOOK" && path === "/profile.php") ||
          (item.platform === "WHATSAPP" && host === "api.whatsapp.com")
        ))
    )
      return null;
    if (
      !result.some(
        (link) =>
          socialDestinationKey(link.url) ===
          socialDestinationKey(item.url as string),
      )
    )
      result.push(
        Object.freeze({
          platform: item.platform as SocialLink["platform"],
          url: item.url,
        }),
      );
  }
  return Object.freeze(result);
}

function socialDestinationKey(value: string): string {
  try {
    const url = new URL(value);
    const host = url.hostname
      .replace(/^www\./, "")
      .replace(/^twitter\.com$/, "x.com")
      .replace(/^(?:m\.facebook|fb)\.com$/, "facebook.com");
    if (host === "wa.me" && /^\/\d{7,15}\/?$/.test(url.pathname))
      return `whatsapp:${url.pathname.replaceAll("/", "")}`;
    if (host === "api.whatsapp.com" && url.pathname === "/send")
      return `whatsapp:${url.searchParams.get("phone")}`;
    return host + url.pathname.replace(/\/$/, "").toLowerCase() + url.search;
  } catch {
    return value;
  }
}

function isApprovedContactEvidence(
  value: unknown,
): value is OpportunityContactCandidate["provenance"] {
  if (
    !isObject(value) ||
    typeof value.recordId !== "string" ||
    typeof value.rawHash !== "string" ||
    !/^sha256:[a-f0-9]{64}$/.test(value.rawHash) ||
    !isObservedAt(value.observedAt)
  )
    return false;
  if (
    typeof value.sourceKey === "string" &&
    primarySourceKeys.has(value.sourceKey)
  ) {
    return (
      value.license === "APPROVED" &&
      officialPrimaryRecord({
        ...value,
        permissionStatus: value.sourcePermissionStatus,
        permissionUrl: value.licenseUrl,
      })
    );
  }
  if (value.sourceKey === "archive.catalog_source") {
    const origin = value.archiveSource;
    return (
      value.license === "APPROVED" &&
      ["PUBLIC_READ", "APPROVED"].includes(
        String(value.sourcePermissionStatus),
      ) &&
      isPublicWebsite(value.url) &&
      isPublicWebsite(value.licenseUrl) &&
      new URL(value.url).origin === new URL(value.licenseUrl).origin &&
      isObject(origin) &&
      typeof origin.key === "string" &&
      /^contact:[a-z0-9][a-z0-9:._-]{0,159}$/.test(origin.key) &&
      nonBlank(origin.sourceFamily) &&
      nonBlank(origin.independenceKey) &&
      typeof origin.firstParty === "boolean" &&
      [
        "IDENTITY",
        "STORE_MATCH",
        "ROLE",
        "CONTACT_VALUE",
        "BUYER_AUTHORITY",
        "REACHABILITY",
      ].includes(String(origin.claimType))
    );
  }
  if (value.sourceKey === "merchant.osm") {
    const id = /^(node|way|relation):([1-9]\d*)$/.exec(value.recordId);
    return Boolean(
      id &&
        Number.isSafeInteger(Number(id[2])) &&
        value.url === `https://www.openstreetmap.org/${id[1]}/${id[2]}` &&
        value.license === "APPROVED" &&
        value.licenseUrl === "https://opendatacommons.org/licenses/odbl/1.0/" &&
        value.attribution === "© OpenStreetMap contributors · ODbL",
    );
  }
  if (
    [
      "archive.tdlr_tabs",
      "archive.official_website",
      "archive.opening_report",
      "archive.business_directory",
    ].includes(String(value.sourceKey))
  ) {
    if (
      value.license !== "APPROVED" ||
      !["PUBLIC_READ", "APPROVED"].includes(
        String(value.sourcePermissionStatus),
      ) ||
      value.licenseUrl !== value.url
    )
      return false;
    if (value.sourceKey === "archive.tdlr_tabs")
      return (
        /^TABS\d{10}$/.test(value.recordId) &&
        value.url ===
          `https://www.tdlr.texas.gov/TABS/Projects/${value.recordId}`
      );
    if (value.sourceKey === "archive.opening_report")
      return (
        /^[a-z0-9-]+$/.test(value.recordId) &&
        value.url === `https://www.whatsopening.com/opening/${value.recordId}`
      );
    if (value.sourceKey === "archive.business_directory")
      return (
        /^[a-z0-9-]+$/.test(value.recordId) &&
        value.url ===
          `https://maps.roadtrippers.com/us/austin-tx/food-drink/${value.recordId}`
      );
    return nonBlank(value.recordId) && isPublicWebsite(value.url);
  }
  if (value.sourceKey === "merchant.official_website")
    return (
      /^sha256:[a-f0-9]{64}$/.test(value.recordId) &&
      isPublicWebsite(value.url) &&
      value.license === "APPROVED" &&
      value.licenseUrl === value.url &&
      value.attribution === "Public business facts from the merchant website"
    );
  if (value.sourceKey === "merchant.overture") {
    const id =
      /^(\d{4}-\d{2}-\d{2}\.\d+):([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.exec(
        value.recordId,
      );
    return Boolean(
      id &&
        value.license === "APPROVED" &&
        value.licenseUrl === "https://docs.overturemaps.org/attribution/" &&
        value.attribution ===
          "Overture Maps Foundation and original providers" &&
        typeof value.url === "string" &&
        new RegExp(
          `^https://overturemaps-us-west-2\\.s3\\.amazonaws\\.com/release/${id[1].replaceAll(".", "\\.")}/theme=places/type=place/[A-Za-z0-9._-]+\\.parquet$`,
        ).test(value.url),
    );
  }
  if (value.sourceKey === "merchant.alltheplaces") {
    const id =
      /^(\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}):([a-z0-9_]+):([^\u0000-\u0020\u007f]{1,2048})$/.exec(
        value.recordId,
      );
    return Boolean(
      id &&
        value.license === "APPROVED" &&
        value.licenseUrl ===
          "https://creativecommons.org/publicdomain/zero/1.0/" &&
        value.attribution === "AllThePlaces contributors" &&
        value.url ===
          `https://alltheplaces-data.openaddresses.io/runs/${id[1]}/output/${id[2]}.geojson`,
    );
  }
  if (value.sourceKey === "merchant.tdlr_tabs")
    return (
      /^TABS\d{10}$/.test(value.recordId) &&
      value.url ===
        `https://www.tdlr.texas.gov/TABS/Projects/${value.recordId}` &&
      value.license === "APPROVED" &&
      value.licenseUrl === "https://www.tdlr.texas.gov/disclaimer.htm" &&
      value.attribution ===
        "Texas Department of Licensing and Regulation · public project tenant"
    );
  if (value.license !== "PUBLIC_DOMAIN") return false;
  if (value.sourceKey === "cms.nppes.organizations")
    return (
      /^\d{10}$/.test(value.recordId) &&
      value.url ===
        `https://npiregistry.cms.hhs.gov/provider-view/${value.recordId}`
    );
  const source =
    typeof value.sourceKey === "string"
      ? municipalSources[value.sourceKey]
      : undefined;
  return Boolean(
    source &&
      /^\d{1,20}$/.test(value.recordId) &&
      value.url ===
        `https://data.austintexas.gov/resource/${source.dataset}.json?${source.idField}=${value.recordId}`,
  );
}

function readMerchantFields(
  value: Record<string, unknown>,
  source: Record<string, unknown>,
): Pick<
  OpportunityContactCandidate,
  "merchantName" | "website" | "contactKind" | "purchasingAuthority"
> | null {
  if (
    !isApprovedContactEvidence(source) ||
    !["UNVERIFIED", "SUPPRESSED"].includes(String(value.status)) ||
    value.permission !== "PUBLIC_SOURCE" ||
    value.purchasingAuthority !== "UNCONFIRMED" ||
    !nonBlank(value.merchantName) ||
    value.merchantName.length > 300 ||
    /[\u0000-\u001f\u007f]/.test(value.merchantName) ||
    (value.website !== undefined && !isPublicWebsite(value.website))
  )
    return null;
  const business =
    value.contactKind === "BUSINESS_CHANNEL" &&
    value.name === null &&
    value.role === "Business contact" &&
    (nonBlank(value.phone) ||
      nonBlank(value.email) ||
      Boolean(readSocialLinks(value.socialLinks)?.length));
  const person =
    (source.sourceKey === "merchant.official_website" ||
      (source.sourceKey === "merchant.tdlr_tabs" &&
        value.role === "Project tenant · buyer unconfirmed" &&
        value.email === null)) &&
    value.contactKind === "PERSON" &&
    nonBlank(value.name) &&
    nonBlank(value.role);
  if (!business && !person) return null;
  if (
    source.sourceKey === "merchant.official_website" &&
    (!isPublicWebsite(value.website) ||
      new URL(value.website).origin !== new URL(source.url).origin)
  )
    return null;
  return {
    merchantName: value.merchantName,
    ...(typeof value.website === "string" ? { website: value.website } : {}),
    contactKind: person ? "PERSON" : "BUSINESS_CHANNEL",
    purchasingAuthority: "UNCONFIRMED",
  };
}

// Syntax screening only: server-side website reads separately resolve and pin
// public destination IPs. No DNS or Node-only dependency belongs in this model.
function isPublicWebsite(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    /[\u0000-\u0020\u007f\\]/.test(value)
  )
    return false;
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

const municipalSources: Readonly<
  Record<string, { dataset: string; idField: string }>
> = {
  "austin.sign_banner_permits": { dataset: "8wgz-z8nv", idField: "permit_id" },
  "austin.construction_permits.commercial": {
    dataset: "3syk-w9eu",
    idField: "project_id",
  },
};

function nonBlank(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function nullableText(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  return typeof value === "string" ? value.trim() || null : undefined;
}

function isStatus(
  value: unknown,
): value is OpportunityContactCandidate["status"] {
  return (
    value === "SOURCE_PROVIDED" ||
    value === "UNVERIFIED" ||
    value === "SUPPRESSED"
  );
}

function isPermission(
  value: unknown,
): value is OpportunityContactCandidate["permission"] {
  return (
    value === "PUBLIC_SOURCE" || value === "ORG_PROVIDED" || value === "UNKNOWN"
  );
}

function isSourceUrl(value: unknown): value is string {
  if (!nonBlank(value)) return false;
  try {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function isObservedAt(value: unknown): value is string {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
  )
    return false;
  const timestamp = Date.parse(value);
  return (
    Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().slice(0, 10) === value.slice(0, 10)
  );
}

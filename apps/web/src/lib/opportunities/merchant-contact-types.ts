import type { OpportunityContactCandidate } from "./contact-read-model";

export type MerchantOpportunity = Readonly<{
  id: string;
  organizationId: string;
  businessName: string;
  address: string;
  evidence: readonly Readonly<{ sourceKey: string; recordId: string }>[];
}>;

export type MerchantSite = Readonly<{
  opportunityId: string;
  hints: readonly string[];
  streetAddress: string;
  city: string;
  state: string;
  postalCode: string;
  latitude?: number;
  longitude?: number;
}>;

export type MerchantPlace = Readonly<{
  type: "node" | "way" | "relation";
  id: number;
  tags: Readonly<Record<string, string>>;
  lat?: number;
  lon?: number;
  center?: Readonly<{ lat: number; lon: number }>;
  source?: OpportunityContactCandidate["provenance"];
  socialLinks?: OpportunityContactCandidate["socialLinks"];
  person?: WebsitePerson;
}>;

export type MerchantMatch = Readonly<{
  state: "MATCHED" | "IDENTITY_UNKNOWN" | "AMBIGUOUS" | "NOT_FOUND";
  place?: MerchantPlace;
  merchantName?: string;
  website?: string;
}>;

export type WebsitePerson = Readonly<{
  name: string;
  role: string;
  phone: string | null;
  email: string | null;
  socialLinks?: OpportunityContactCandidate["socialLinks"];
}>;

export type WebsiteEvidence = Readonly<{
  identityMatches: boolean;
  businessName: string | null;
  phone: string | null;
  email: string | null;
  people: readonly WebsitePerson[];
  links: readonly string[];
  socialLinks?: OpportunityContactCandidate["socialLinks"];
  publishedWhatsAppNumbers?: readonly string[];
  whatsappPhoneMatch?:
    | "NOT_PUBLISHED_IN_SOURCE"
    | "PUBLISHED_SAME_NUMBER"
    | "PUBLISHED_DIFFERENT_NUMBER"
    | "PUBLISHED_NUMBER_UNASSESSED";
}>;

export type MerchantLookupState =
  | "RELEVANT_PERSON"
  | "BUSINESS_CHANNEL"
  | "WEBSITE_ONLY"
  | "IDENTITY_UNKNOWN"
  | "AMBIGUOUS"
  | "NO_PUBLIC_MATCH"
  | "SOURCE_UNAVAILABLE"
  | "ROBOTS_DENIED";

export type MerchantContactResult = Readonly<{
  opportunityId: string;
  state: MerchantLookupState;
  merchantName: string | null;
  website: string | null;
  contacts: readonly OpportunityContactCandidate[];
  contactEvidence: readonly OpportunityContactCandidate["provenance"][];
  checkedAt: string;
  purchasingAuthority: "UNCONFIRMED";
  completedSourceKeys?: readonly string[];
}>;

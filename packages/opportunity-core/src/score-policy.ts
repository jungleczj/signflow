export type ScoreBucket = "HOT" | "REVIEW" | "NURTURE" | "ARCHIVE";

export type OpportunityScorePolicy = Readonly<{
  version: string;
  intent: Readonly<Record<string, number>>;
  fit: Readonly<{
    industry: number;
    multiLocation: number;
    serviceRadius: number;
    maximum: number;
  }>;
  reachability: Readonly<{
    websiteAndPhone: number;
    publicBusinessEmail: number;
    maximum: number;
  }>;
  corroboration: Readonly<{ singleSource: number; multipleSources: number }>;
  penalties: Readonly<{
    applicantIsSignCompany: number;
    finalOrInstalled: number;
    permanentlyClosed: number;
    duplicate: number;
  }>;
  buckets: Readonly<{ hot: number; review: number; nurture: number }>;
}>;

export const phase1ScorePolicy: OpportunityScorePolicy = Object.freeze({
  version: "phase1-v1",
  intent: Object.freeze({
    SIGN_PERMIT: 40,
    TENANT_IMPROVEMENT: 25,
    FUTURE_OPENING: 25,
    NEW_BUSINESS_REGISTRATION: 12,
  }),
  fit: Object.freeze({
    industry: 12,
    multiLocation: 8,
    serviceRadius: 5,
    maximum: 20,
  }),
  reachability: Object.freeze({
    websiteAndPhone: 6,
    publicBusinessEmail: 4,
    maximum: 10,
  }),
  corroboration: Object.freeze({ singleSource: 4, multipleSources: 10 }),
  penalties: Object.freeze({
    applicantIsSignCompany: 30,
    finalOrInstalled: 20,
    permanentlyClosed: 50,
    duplicate: 100,
  }),
  buckets: Object.freeze({ hot: 75, review: 55, nurture: 35 }),
});

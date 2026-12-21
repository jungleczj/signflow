export type ScoreBucket = "HOT" | "REVIEW" | "NURTURE" | "ARCHIVE";

export type OpportunityScorePolicy = Readonly<{
  version: string;
  intentMaximum: number;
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
    signApplicationFiled: number;
    unverifiedSignCheck: number;
    unverifiedSignageNeed: number;
  }>;
  buckets: Readonly<{ hot: number; review: number; nurture: number }>;
}>;

export const phase1ScorePolicy: OpportunityScorePolicy = Object.freeze({
  version: "phase1-v4",
  intentMaximum: 48,
  intent: Object.freeze({
    SIGN_PERMIT: 15,
    TENANT_IMPROVEMENT: 48,
    FUTURE_OPENING: 35,
    NEW_BUSINESS_REGISTRATION: 12,
  }),
  fit: Object.freeze({
    industry: 10,
    multiLocation: 1,
    serviceRadius: 1,
    maximum: 12,
  }),
  reachability: Object.freeze({
    websiteAndPhone: 4,
    publicBusinessEmail: 2,
    maximum: 6,
  }),
  corroboration: Object.freeze({ singleSource: 2, multipleSources: 4 }),
  penalties: Object.freeze({
    applicantIsSignCompany: 30,
    finalOrInstalled: 20,
    permanentlyClosed: 50,
    duplicate: 100,
    signApplicationFiled: 25,
    unverifiedSignCheck: 10,
    unverifiedSignageNeed: 6,
  }),
  buckets: Object.freeze({ hot: 75, review: 55, nurture: 35 }),
});

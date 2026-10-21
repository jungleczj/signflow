export type LicenseDecision = "PUBLIC_DOMAIN" | "APPROVED";

export type SourceRecord = Readonly<{
  sourceKey: string;
  sourceRecordId: string;
  sourceUrl: string;
  observedAt: string;
  rawHash: string;
  rawEnvelope: Readonly<Record<string, unknown>>;
  responseHeaders: Readonly<Record<string, string>>;
  licenseDecision: LicenseDecision;
  data: Readonly<Record<string, unknown>>;
}>;

export type QuarantinedRecord = Readonly<{
  sourceKey: string;
  sourceRecordId?: string;
  sourceUrl: string;
  observedAt: string;
  rawHash: string;
  rawEnvelope: unknown;
  responseHeaders: Readonly<Record<string, string>>;
  licenseDecision: LicenseDecision;
  reason: "SCHEMA_DRIFT";
}>;

export type SourcePage = Readonly<{
  records: readonly SourceRecord[];
  quarantined: readonly QuarantinedRecord[];
  nextCursor?: string;
}>;

export type FetchPageInput = Readonly<{
  cursor?: string;
  direction?: "asc" | "desc";
  since?: string;
  limit: number;
  signal: AbortSignal;
}>;

export interface SourceConnector {
  readonly sourceKey: string;
  fetchPage(input: FetchPageInput): Promise<SourcePage>;
}

export type HttpResponse = Readonly<{
  status: number;
  body: unknown;
  headers?: Readonly<Record<string, string>>;
}>;

export interface HttpClient {
  request(url: string, init: { signal: AbortSignal }): Promise<HttpResponse>;
}

export type ConnectorDependencies = Readonly<{
  http: HttpClient;
  observedAt: string;
  sleep: (milliseconds: number, signal: AbortSignal) => Promise<void>;
  random: () => number;
  requestTimeoutMilliseconds?: number;
}>;

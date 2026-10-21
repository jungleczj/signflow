import { createHash } from "node:crypto";

import type {
  ConnectorDependencies,
  FetchPageInput,
  SourceConnector,
  SourcePage,
  SourceRecord,
} from "./contract";
import { decodeCursor, encodeCursor } from "./cursor";

export type SocrataDefinition = Readonly<{
  sourceKey: string;
  endpoint: string;
  datasetPage: string;
  baseWhere: string;
  select: readonly string[];
  orderField: string;
  tieBreakerFields: readonly string[];
  businessFieldMap: Readonly<Record<string, string>>;
  requiredBusinessFields: readonly string[];
  optionalBusinessFields?: readonly string[];
  fieldValidators: Readonly<Record<string, (value: unknown) => boolean>>;
  sourceRecordId(record: Record<string, unknown>): string | undefined;
  recordQuery(sourceRecordId: string): Readonly<Record<string, string>>;
  cursorValue(record: Record<string, unknown>): string | undefined;
  cursorTieBreakers(
    record: Record<string, unknown>,
  ): readonly string[] | undefined;
}>;

export function createSocrataConnector(
  definition: SocrataDefinition,
  dependencies: ConnectorDependencies,
): SourceConnector {
  return {
    sourceKey: definition.sourceKey,
    async fetchPage(input): Promise<SourcePage> {
      assertFetchInput(input);
      const url = buildUrl(definition, input);
      const response = await requestWithRetry(url, input, dependencies);
      if (!Array.isArray(response.body)) {
        throw new Error("SOURCE_RESPONSE_INVALID");
      }

      const records: SourceRecord[] = [];
      const quarantined: SourcePage["quarantined"][number][] = [];
      for (const raw of response.body) {
        const normalized = normalizeRawRecord(
          definition,
          raw,
          dependencies.observedAt,
          response.headers ?? {},
        );
        if (normalized) {
          records.push(normalized);
        } else {
          const sourceRecordId = readSourceRecordId(raw);
          const rawEnvelope = deepFreeze(structuredClone(raw));
          quarantined.push({
            sourceKey: definition.sourceKey,
            ...(sourceRecordId ? { sourceRecordId } : {}),
            sourceUrl: sourceRecordId
              ? exactRecordUrl(definition, sourceRecordId)
              : definition.datasetPage,
            observedAt: dependencies.observedAt,
            rawHash: `sha256:${createHash("sha256").update(stableJson(rawEnvelope)).digest("hex")}`,
            rawEnvelope,
            responseHeaders: deepFreeze(
              structuredClone(response.headers ?? {}),
            ),
            licenseDecision: "PUBLIC_DOMAIN",
            reason: "SCHEMA_DRIFT",
          });
        }
      }

      const last = response.body.at(-1);
      const sourceRecordId =
        readSourceRecordId(last) ??
        (isRecord(last) ? definition.sourceRecordId(last) : undefined);
      const cursorValue = isRecord(last)
        ? definition.cursorValue(last)
        : undefined;
      const tieBreakers = isRecord(last)
        ? definition.cursorTieBreakers(last)
        : undefined;
      return {
        records,
        quarantined,
        ...(sourceRecordId && cursorValue && tieBreakers
          ? { nextCursor: encodeCursor({ value: cursorValue, tieBreakers }) }
          : {}),
      };
    },
  };
}

function buildUrl(
  definition: SocrataDefinition,
  input: FetchPageInput,
): string {
  const url = new URL(definition.endpoint);
  const direction = input.direction ?? "asc";
  const since = input.since
    ? definition.orderField === "permit_in_date"
      ? input.since.replace(/Z$/, "")
      : input.since.slice(0, 10)
    : null;
  url.searchParams.set("$select", definition.select.join(","));
  url.searchParams.set(
    "$order",
    [definition.orderField, ...definition.tieBreakerFields]
      .map((field) => `${field} ${direction}`)
      .join(","),
  );
  url.searchParams.set("$limit", String(input.limit));
  const baseWhere = since
    ? `(${definition.baseWhere}) and ${definition.orderField} >= '${escapeLiteral(since)}'`
    : definition.baseWhere;
  url.searchParams.set("$where", baseWhere);
  if (input.cursor) {
    const cursor = decodeCursor(input.cursor);
    if (cursor.tieBreakers.length !== definition.tieBreakerFields.length) {
      throw new Error("SOURCE_CURSOR_INVALID");
    }
    url.searchParams.set(
      "$where",
      `(${baseWhere}) and (${buildKeysetWhere(definition, cursor, direction)})`,
    );
  }
  return url.toString();
}

async function requestWithRetry(
  url: string,
  input: FetchPageInput,
  dependencies: ConnectorDependencies,
): Promise<{ body: unknown; headers?: Readonly<Record<string, string>> }> {
  const timeoutSignal = AbortSignal.timeout(
    dependencies.requestTimeoutMilliseconds ?? 10_000,
  );
  const signal = AbortSignal.any([input.signal, timeoutSignal]);

  for (let attempt = 0; attempt <= 3; attempt += 1) {
    const response = await dependencies.http.request(url, { signal });
    if (response.status >= 200 && response.status < 300) {
      return { body: response.body, headers: response.headers };
    }
    if (response.status !== 429 && response.status < 500) {
      throw new Error(`SOURCE_HTTP_ERROR:${response.status}`);
    }
    if (attempt === 3) {
      throw new Error("SOURCE_RETRY_EXHAUSTED");
    }
    const delay = 100 * 2 ** attempt + Math.floor(dependencies.random() * 50);
    await dependencies.sleep(delay, signal);
  }
  throw new Error("SOURCE_RETRY_EXHAUSTED");
}

function normalizeRawRecord(
  definition: SocrataDefinition,
  raw: unknown,
  observedAt: string,
  responseHeaders: Readonly<Record<string, string>>,
): SourceRecord | null {
  if (!isRecord(raw)) {
    return null;
  }
  const sourceRecordId =
    readSourceRecordId(raw) ?? definition.sourceRecordId(raw);
  const data = isRecord(raw.observed)
    ? raw.observed
    : Object.fromEntries(
        Object.entries(definition.businessFieldMap).map(([output, input]) => [
          output,
          raw[input],
        ]),
      );
  if (
    !sourceRecordId ||
    !definition.requiredBusinessFields.every((field) => {
      const validator = definition.fieldValidators[field];
      return validator !== undefined && validator(data[field]);
    }) ||
    !(definition.optionalBusinessFields ?? []).every((field) => {
      const value = data[field];
      if (value === undefined || value === null || value === "") return true;
      const validator = definition.fieldValidators[field];
      return validator !== undefined && validator(value);
    })
  ) {
    return null;
  }
  const minimized = Object.fromEntries(
    [
      ...definition.requiredBusinessFields,
      ...(definition.optionalBusinessFields ?? []),
    ]
      .filter(
        (field) =>
          data[field] !== undefined &&
          data[field] !== null &&
          data[field] !== "",
      )
      .map((field) => [field, data[field]]),
  );
  const rawEnvelope = deepFreeze(structuredClone(raw));
  return Object.freeze({
    sourceKey: definition.sourceKey,
    sourceRecordId,
    sourceUrl: exactRecordUrl(definition, sourceRecordId),
    observedAt,
    rawHash: `sha256:${createHash("sha256").update(stableJson(rawEnvelope)).digest("hex")}`,
    rawEnvelope,
    responseHeaders: deepFreeze(structuredClone(responseHeaders)),
    licenseDecision: "PUBLIC_DOMAIN",
    data: Object.freeze(minimized),
  });
}

function exactRecordUrl(
  definition: SocrataDefinition,
  sourceRecordId: string,
): string {
  const url = new URL(definition.endpoint);
  for (const [field, value] of Object.entries(
    definition.recordQuery(sourceRecordId),
  )) {
    url.searchParams.set(field, value);
  }
  return url.toString();
}

function readSourceRecordId(raw: unknown): string | undefined {
  if (!isRecord(raw)) {
    return undefined;
  }
  const value = raw.sourceRecordId ?? raw.source_record_id;
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function assertFetchInput(input: FetchPageInput): void {
  if (
    !Number.isSafeInteger(input.limit) ||
    input.limit < 1 ||
    input.limit > 1000
  ) {
    throw new Error("SOURCE_LIMIT_INVALID");
  }
  if (input.signal.aborted) {
    throw input.signal.reason;
  }
  if (input.since && Number.isNaN(Date.parse(input.since))) {
    throw new Error("SOURCE_SINCE_INVALID");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(",")}]`;
  }
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function deepFreeze<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) {
    return value;
  }
  for (const child of Object.values(value)) {
    deepFreeze(child);
  }
  return Object.freeze(value);
}

export function isNonBlankString(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export function isIsoDateString(value: unknown): boolean {
  if (!isNonBlankString(value)) {
    return false;
  }
  const text = value as string;
  const calendar = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (!calendar) {
    return false;
  }
  const year = Number(calendar[1]);
  const month = Number(calendar[2]);
  const day = Number(calendar[3]);
  const exactDate = new Date(Date.UTC(year, month - 1, day));
  return (
    /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(
      text,
    ) &&
    exactDate.getUTCFullYear() === year &&
    exactDate.getUTCMonth() === month - 1 &&
    exactDate.getUTCDate() === day &&
    !Number.isNaN(Date.parse(text))
  );
}

export function isUsZipString(value: unknown): boolean {
  return typeof value === "string" && /^\d{5}(?:-\d{4})?$/.test(value);
}

function escapeLiteral(value: string): string {
  return value.replaceAll("'", "''");
}

function buildKeysetWhere(
  definition: SocrataDefinition,
  cursor: ReturnType<typeof decodeCursor>,
  direction: "asc" | "desc",
): string {
  const comparator = direction === "desc" ? "<" : ">";
  const equals: string[] = [
    `${definition.orderField} = '${escapeLiteral(cursor.value)}'`,
  ];
  const conditions = [
    `${definition.orderField} ${comparator} '${escapeLiteral(cursor.value)}'`,
  ];
  definition.tieBreakerFields.forEach((field, index) => {
    const tieBreaker = cursor.tieBreakers[index];
    if (!tieBreaker) {
      throw new Error("SOURCE_CURSOR_INVALID");
    }
    conditions.push(
      `(${equals.join(" and ")} and ${field} ${comparator} '${escapeLiteral(tieBreaker)}')`,
    );
    equals.push(`${field} = '${escapeLiteral(tieBreaker)}'`);
  });
  return conditions.join(" or ");
}

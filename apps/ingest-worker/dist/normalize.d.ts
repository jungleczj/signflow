import type { PreparedIngestion } from "@signflow/opportunity-core";
export declare function toDatabaseRecords(prepared: PreparedIngestion): ({
    sourceRecordId: string;
    sourceUrl: string;
    observedAt: string;
    rawHash: string;
    licenseDecision: "PUBLIC_DOMAIN" | "APPROVED";
    responseHeaders: Readonly<Record<string, string>>;
    rawPayload: Readonly<Record<string, unknown>>;
    signal: Readonly<{
        signalType: string;
        effectiveAt?: string;
        businessName?: string;
        addressLine1?: string;
        city?: string;
        state?: string;
        postalCode?: string;
        latitude?: number;
        longitude?: number;
        evidence: Readonly<Record<string, unknown>>;
    }>;
} | {
    sourceUrl: string;
    observedAt: string;
    rawHash: string;
    licenseDecision: "PUBLIC_DOMAIN" | "APPROVED";
    responseHeaders: Readonly<Record<string, string>>;
    rawPayload: unknown;
    quarantineReason: string;
    sourceRecordId?: string | undefined;
})[];
//# sourceMappingURL=normalize.d.ts.map
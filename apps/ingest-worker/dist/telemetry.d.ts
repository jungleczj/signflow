export type SourceRunTelemetryEvent = Readonly<{
    event: "SOURCE_PAGE_COMMITTED";
    sourceKey: string;
    logicalSignals: number;
    opportunitiesCreated: number;
    quarantined: number;
    replayed: boolean;
    traceId: string;
}>;
export interface SourceRunTelemetry {
    record(event: SourceRunTelemetryEvent): void;
}
//# sourceMappingURL=telemetry.d.ts.map
export type OutboxMessage = Readonly<{
    id: string;
    topic: "SignalObserved";
    attempts: number;
    payload: Readonly<{
        organizationId: string;
        signalId: string;
        traceId: string;
    }>;
}>;
export interface OutboxDeliveryPorts {
    publish(message: OutboxMessage): Promise<void>;
    markPublished(messageId: string): Promise<void>;
    markFailed(messageId: string, reason: "OUTBOX_PUBLISH_FAILED"): Promise<void>;
}
export declare function deliverOutboxMessage(message: OutboxMessage, ports: OutboxDeliveryPorts): Promise<void>;
//# sourceMappingURL=outbox-consumer.d.ts.map
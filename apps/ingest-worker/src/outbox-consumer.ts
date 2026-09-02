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

export async function deliverOutboxMessage(
  message: OutboxMessage,
  ports: OutboxDeliveryPorts,
): Promise<void> {
  if (!Number.isSafeInteger(message.attempts) || message.attempts >= 3) {
    throw new Error("OUTBOX_RETRY_EXHAUSTED");
  }
  try {
    await ports.publish(message);
  } catch (error) {
    await ports.markFailed(message.id, "OUTBOX_PUBLISH_FAILED");
    throw error;
  }
  await ports.markPublished(message.id);
}

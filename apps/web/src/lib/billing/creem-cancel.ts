/** Server-only CREEM subscription cancellation port (ADR-0016). */

import type { CreemRuntimeConfig } from "./creem-runtime";

export class CreemCancelError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "CreemCancelError";
  }
}

export type CreemCancelPort = Readonly<{
  cancel: (subscriptionId: string) => Promise<void>;
}>;

const SUBSCRIPTION_ID = /^sub_[A-Za-z0-9_-]+$/;

export function createCreemCancelPort(
  config: CreemRuntimeConfig,
  fetchImpl: typeof fetch = fetch,
): CreemCancelPort {
  return {
    async cancel(subscriptionId) {
      if (!SUBSCRIPTION_ID.test(subscriptionId))
        throw new CreemCancelError("CANCEL_SUBSCRIPTION_INVALID_ID");

      let response: Response;
      try {
        response = await fetchImpl(
          `${config.apiBase}/subscriptions/${subscriptionId}/cancel`,
          {
            method: "POST",
            headers: {
              "x-api-key": config.apiKey,
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify({ mode: "immediate" }),
            cache: "no-store",
          },
        );
      } catch {
        throw new CreemCancelError("CREEM_CANCEL_REQUEST_FAILED");
      }
      if (response.ok) return;
      throw new CreemCancelError(`CREEM_CANCEL_FAILED_${response.status}`);
    },
  };
}

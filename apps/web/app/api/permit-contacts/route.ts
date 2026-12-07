import { handlePermitContactLookup } from "../../../src/lib/opportunities/permit-contact-http";
import {
  lookupPermitContacts,
  type PermitContactOpportunity,
} from "../../../src/lib/opportunities/permit-contact-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;

// Reads approved public records only: no tenant read/write, credential,
// applicant address, outbound message or contact payload logging.
export async function POST(request: Request) {
  return handlePermitContactLookup(request, {
    lookup: (opportunities, signal) =>
      lookupPermitContacts(
        {
          opportunities: opportunities as readonly PermitContactOpportunity[],
          signal,
        },
        {
          now: () => new Date(),
          request: async (url, sourceSignal) => {
            const response = await fetch(url, {
              headers: { accept: "application/json" },
              cache: "no-store",
              redirect: "error",
              signal: sourceSignal,
            });
            return {
              status: response.status,
              body: response.ok ? await response.json() : null,
            };
          },
        },
      ),
  });
}

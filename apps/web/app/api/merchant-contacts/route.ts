import { handleMerchantContactLookup } from "../../../src/lib/opportunities/merchant-contact-http";
import { merchantContactRuntime } from "../../../src/lib/opportunities/merchant-contact-runtime";
import type { MerchantOpportunity } from "../../../src/lib/opportunities/merchant-contact-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Public-source reads only. The supplied tenant identity isolates the in-memory
// command cache; it grants no tenant access and is never returned or logged.
export async function POST(request: Request): Promise<Response> {
  return handleMerchantContactLookup(request, {
    lookup: (opportunities, signal) =>
      merchantContactRuntime.lookup(
        opportunities as readonly MerchantOpportunity[],
        signal,
      ),
  });
}

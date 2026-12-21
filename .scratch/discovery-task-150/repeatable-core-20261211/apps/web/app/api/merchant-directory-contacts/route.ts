import { handleMerchantContactLookup } from "../../../src/lib/opportunities/merchant-contact-http";
import { merchantDirectoryRuntime } from "../../../src/lib/opportunities/merchant-directory-runtime";
import type { MerchantOpportunity } from "../../../src/lib/opportunities/merchant-contact-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export function POST(request: Request) {
  return handleMerchantContactLookup(request, {
    lookup: (items, signal) =>
      merchantDirectoryRuntime.lookup(
        items as readonly MerchantOpportunity[],
        signal,
      ),
  });
}

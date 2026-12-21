import { createMerchantSiteReader } from "../../apps/web/src/lib/opportunities/merchant-site-reader.ts";
import { inspectMerchantWebsite } from "../../apps/web/src/lib/opportunities/merchant-website-evidence.ts";

// Parent captures stdout in memory; this program is never run as a logging CLI.
let input = "";
for await (const chunk of process.stdin) input += chunk;
const jobs = JSON.parse(input);
if (
  !Array.isArray(jobs) ||
  jobs.length > 140 ||
  new Set(jobs.map((job) => job.url)).size > 20
)
  throw new Error("EVALUATION_SCOPE_INVALID");
const reader = createMerchantSiteReader();
const cache = new Map();
const pages = [];
for (const job of jobs) {
  if (!cache.has(job.url))
    cache.set(job.url, await reader.read(job.url, AbortSignal.timeout(12_000)));
  const page = cache.get(job.url);
  pages.push({
    ...page,
    evidence:
      page.state === "READY"
        ? inspectMerchantWebsite(page.html, page.url, job.expected)
        : null,
  });
}
process.stdout.write(JSON.stringify(pages));

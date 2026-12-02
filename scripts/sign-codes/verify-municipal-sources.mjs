import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { MUNICIPAL_SOURCE_REGISTRY } from "../../apps/web/src/lib/sign-codes/municipal-source-registry.ts";
import { sha256, validatedSourceUrl } from "./check-sources.mjs";

const MAX_BYTES = 12 * 1024 * 1024;
// Large reviewed fee PDFs can take ~15s to stream; allow headroom without
// weakening HTTPS/host/size checks.
const TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 2;
const USER_AGENT = "SignFlow-municipal-source-review/1.0";

const VERDICT_KEYS = {
  VERIFIED: "verified",
  UNREACHABLE: "unreachable",
  HOST_MISMATCH: "hostMismatch",
  CONTENT_MISMATCH: "contentMismatch",
};

function readableHtml(body) {
  return body
    .toString("utf8")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ");
}

function baseResult(source) {
  return {
    title: source.title,
    url: source.url,
    expectedHost: source.expectedHost,
    role: source.role,
    hostClass: source.hostClass,
    reviewedAt: source.reviewedAt,
    status: null,
    finalUrl: source.url,
    finalHost: null,
    hostMatch: false,
    contentType: null,
    sha256: null,
    bytes: 0,
    redirects: 0,
    markersFound: [],
    markersMissing: [],
    markersSkipped: false,
    verdict: "UNREACHABLE",
    error: null,
  };
}

/**
 * Fetch one reviewed municipal source and classify it against its expected
 * host and expected HTML markers. Only same-origin redirect hops are followed.
 */
export async function verifyMunicipalSource(source, fetchImpl = fetch) {
  const result = baseResult(source);
  let target;
  try {
    target = validatedSourceUrl(source.url);
  } catch {
    result.error = "INVALID_URL";
    return result;
  }
  result.finalHost = target.hostname;
  result.hostMatch = target.hostname === source.expectedHost;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    for (let hop = 0; ; hop++) {
      const response = await fetchImpl(target, {
        redirect: "manual",
        signal: controller.signal,
        headers: { "user-agent": USER_AGENT },
      });
      result.status = response.status;
      result.contentType = response.headers.get("content-type");

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location) {
          result.error = "REDIRECT_WITHOUT_LOCATION";
          return result;
        }
        let next;
        try {
          next = new URL(location, target);
          validatedSourceUrl(next.href);
        } catch {
          result.error = "INVALID_REDIRECT";
          result.verdict = "HOST_MISMATCH";
          return result;
        }
        if (next.origin !== target.origin) {
          result.finalUrl = next.href;
          result.finalHost = next.hostname;
          result.hostMatch = next.hostname === source.expectedHost;
          result.error = "CROSS_ORIGIN_REDIRECT";
          result.verdict = "HOST_MISMATCH";
          return result;
        }
        if (hop >= MAX_REDIRECTS) {
          result.error = "TOO_MANY_REDIRECTS";
          return result;
        }
        result.redirects = hop + 1;
        target = next;
        result.finalUrl = target.href;
        result.finalHost = target.hostname;
        result.hostMatch = target.hostname === source.expectedHost;
        continue;
      }

      if (!response.ok) {
        result.error = "HTTP_ERROR";
        return result;
      }
      if (!result.hostMatch) {
        result.error = "HOST_MISMATCH";
        result.verdict = "HOST_MISMATCH";
        return result;
      }

      const statedLength = Number(response.headers.get("content-length"));
      if (Number.isFinite(statedLength) && statedLength > MAX_BYTES) {
        result.error = "TOO_LARGE";
        return result;
      }
      const reader = response.body?.getReader();
      if (!reader) {
        result.error = "NO_BODY";
        return result;
      }
      const chunks = [];
      let bytes = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_BYTES) {
          await reader.cancel();
          result.bytes = bytes;
          result.error = "TOO_LARGE";
          return result;
        }
        chunks.push(value);
      }
      result.bytes = bytes;
      const body = Buffer.concat(chunks, bytes);
      result.sha256 = sha256(body);

      if (/text\/html/i.test(result.contentType ?? "")) {
        const readable = readableHtml(body);
        for (const marker of source.expectedMarkers ?? []) {
          if (readable.toLowerCase().includes(marker.toLowerCase())) {
            result.markersFound.push(marker);
          } else {
            result.markersMissing.push(marker);
          }
        }
        result.verdict = result.markersMissing.length
          ? "CONTENT_MISMATCH"
          : "VERIFIED";
      } else {
        result.markersSkipped = true;
        result.verdict = "VERIFIED";
      }
      return result;
    }
  } catch (error) {
    result.error = error?.name === "AbortError" ? "TIMEOUT" : "FETCH_FAILED";
    result.verdict = "UNREACHABLE";
    return result;
  } finally {
    clearTimeout(timeout);
  }
}

function summarize(jurisdictions) {
  const summary = {
    total: 0,
    verified: 0,
    unreachable: 0,
    hostMismatch: 0,
    contentMismatch: 0,
  };
  for (const jurisdiction of jurisdictions) {
    for (const source of jurisdiction.sources) {
      summary.total += 1;
      const key = VERDICT_KEYS[source.verdict];
      if (key) summary[key] += 1;
    }
  }
  return summary;
}

/** Verify every source in every jurisdiction, with bounded concurrency. */
export async function verifyRegistry(
  registry = MUNICIPAL_SOURCE_REGISTRY,
  fetchImpl = fetch,
) {
  const cache = new Map();
  const results = new Array(registry.length);
  let next = 0;
  async function worker() {
    while (next < registry.length) {
      const index = next++;
      const entry = registry[index];
      const sources = [];
      for (const source of entry.sources) {
        if (!cache.has(source.url)) {
          cache.set(source.url, verifyMunicipalSource(source, fetchImpl));
        }
        sources.push(await cache.get(source.url));
      }
      results[index] = {
        jurisdictionKey: entry.jurisdictionKey,
        city: entry.city,
        stateCode: entry.stateCode,
        notes: entry.notes,
        sources,
      };
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(4, registry.length) }, worker),
  );
  return {
    verifiedAt: new Date().toISOString(),
    summary: summarize(results),
    jurisdictions: results,
  };
}

function cell(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ");
}

function renderMarkdown(report) {
  const { summary } = report;
  const lines = [
    "# Municipal source verification",
    "",
    `Verified at: ${report.verifiedAt}`,
    "",
    `Total: ${summary.total} | Verified: ${summary.verified} | Unreachable: ${summary.unreachable} | Host mismatch: ${summary.hostMismatch} | Content mismatch: ${summary.contentMismatch}`,
    "",
  ];
  for (const jurisdiction of report.jurisdictions) {
    lines.push(
      `## ${cell(jurisdiction.city)} (${cell(jurisdiction.jurisdictionKey)})`,
      "",
      "| Source | Role | Expected host | Verdict | Status | Missing markers |",
      "| --- | --- | --- | --- | --- | --- |",
    );
    for (const source of jurisdiction.sources) {
      lines.push(
        `| ${cell(source.title)} | ${cell(source.role)} | ${cell(source.expectedHost)} | ${cell(source.verdict)} | ${cell(source.status)} | ${cell(source.markersMissing.join(", "))} |`,
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const option = (flag) => {
    const index = args.indexOf(flag);
    return index === -1 ? null : args[index + 1];
  };
  const out = option("--out");
  if (!out) {
    throw new Error(
      "Usage: verify-municipal-sources.mjs --out FILE [--md FILE]",
    );
  }
  const md = option("--md");
  const report = await verifyRegistry();
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, `${JSON.stringify(report, null, 2)}\n`);
  if (md) {
    await mkdir(dirname(md), { recursive: true });
    await writeFile(md, renderMarkdown(report));
  }
  process.stdout.write(
    `${JSON.stringify({ verifiedAt: report.verifiedAt, summary: report.summary, out, md: md ?? null })}\n`,
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}

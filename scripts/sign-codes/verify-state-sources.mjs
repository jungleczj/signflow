import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import {
  STATE_SIGN_CODE_REFERENCES,
  SIGN_CODE_REFERENCE_REVIEWED_AT,
} from "../../apps/web/src/lib/sign-codes/catalog.ts";
import { verifyMunicipalSource } from "./verify-municipal-sources.mjs";

const USER_AGENT = "SignFlow-state-source-review/1.0";

/** Flatten the hardcoded state catalog into verifiable source records. */
export function stateSources(catalog = STATE_SIGN_CODE_REFERENCES) {
  const rows = [];
  for (const [stateCode, reference] of Object.entries(catalog)) {
    for (const source of reference.sources) {
      let expectedHost = null;
      try {
        expectedHost = new URL(source.url).hostname;
      } catch {
        expectedHost = null;
      }
      rows.push({
        stateCode,
        stateName: reference.stateName,
        title: source.title,
        url: source.url,
        expectedHost,
        role: "STATE_GUIDANCE",
        hostClass: /\.gov$/i.test(expectedHost ?? "") ? "GOV" : "UNKNOWN",
        reviewedAt: SIGN_CODE_REFERENCE_REVIEWED_AT,
        expectedMarkers: [],
      });
    }
  }
  return rows;
}

function summarize(sources) {
  const summary = {
    total: sources.length,
    verified: 0,
    unreachable: 0,
    hostMismatch: 0,
    contentMismatch: 0,
    byState: {},
  };
  for (const source of sources) {
    const key = {
      VERIFIED: "verified",
      UNREACHABLE: "unreachable",
      HOST_MISMATCH: "hostMismatch",
      CONTENT_MISMATCH: "contentMismatch",
    }[source.verdict];
    if (key) summary[key] += 1;
    const perState = (summary.byState[source.stateCode] ??= {
      total: 0,
      verified: 0,
    });
    perState.total += 1;
    if (source.verdict === "VERIFIED") perState.verified += 1;
  }
  return summary;
}

/** Verify every state-level source with bounded concurrency and a URL cache. */
export async function verifyStateSources(
  sources = stateSources(),
  fetchImpl = fetch,
) {
  const cache = new Map();
  const results = new Array(sources.length);
  let next = 0;
  async function worker() {
    while (next < sources.length) {
      const index = next++;
      const source = sources[index];
      if (!cache.has(source.url)) {
        cache.set(
          source.url,
          verifyMunicipalSource(
            { ...source, userAgent: USER_AGENT },
            fetchImpl,
          ),
        );
      }
      const verified = await cache.get(source.url);
      results[index] = {
        stateCode: source.stateCode,
        stateName: source.stateName,
        ...verified,
      };
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(6, sources.length) }, worker),
  );
  return {
    verifiedAt: new Date().toISOString(),
    summary: summarize(results),
    sources: results,
  };
}

function cell(value) {
  return String(value ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ");
}

function renderMarkdown(report) {
  const { summary } = report;
  const lines = [
    "# State sign-code source verification",
    "",
    `Verified at: ${report.verifiedAt}`,
    "",
    `Total: ${summary.total} | Verified: ${summary.verified} | Unreachable: ${summary.unreachable} | Host mismatch: ${summary.hostMismatch} | Content mismatch: ${summary.contentMismatch}`,
    "",
    "| State | Title | URL | Host class | Verdict | HTTP | Final host |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const source of report.sources) {
    lines.push(
      `| ${cell(source.stateCode)} | ${cell(source.title)} | ${cell(source.url)} | ${cell(source.hostClass)} | ${cell(source.verdict)} | ${cell(source.status)} | ${cell(source.finalHost)} |`,
    );
  }
  return `${lines.join("\n")}\n`;
}

async function main() {
  const args = process.argv.slice(2);
  const option = (flag) => {
    const index = args.indexOf(flag);
    return index === -1 ? null : args[index + 1];
  };
  const out = option("--out");
  if (!out) {
    throw new Error("Usage: verify-state-sources.mjs --out FILE [--md FILE]");
  }
  const report = await verifyStateSources();
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, `${JSON.stringify(report, null, 2)}\n`);
  const md = option("--md");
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

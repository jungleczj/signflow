import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { repairMissingDevCss } from "./dev-next-css-integrity.mjs";

const webRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../apps/web",
);
const env = { ...process.env };
env.HTTP_PROXY ||= env.http_proxy;
env.HTTPS_PROXY ||= env.https_proxy;
env.ALL_PROXY ||= env.all_proxy;
const explicitLocalProxy = env.SIGNFLOW_DEV_PROXY_URL;
if (explicitLocalProxy) {
  env.HTTP_PROXY = explicitLocalProxy;
  env.HTTPS_PROXY = explicitLocalProxy;
} else {
  const configuredProxy = env.HTTPS_PROXY || env.ALL_PROXY || env.HTTP_PROXY;
  if (configuredProxy) {
    env.HTTP_PROXY ||= configuredProxy;
    env.HTTPS_PROXY ||= configuredProxy;
  } else {
    const localProxyUrl = "http://127.0.0.1:7897";
    env.HTTP_PROXY = localProxyUrl;
    env.HTTPS_PROXY = localProxyUrl;
    console.info(
      "[mockup dev] Using the local provider proxy fallback. Override it with HTTPS_PROXY or SIGNFLOW_DEV_PROXY_URL.",
    );
  }
}

// This is supported from Node 24.0 (the repository engine floor); the CLI
// flag was added later and would prevent startup on early Node 24 releases.
env.NODE_USE_ENV_PROXY = "1";

const noProxy = new Set(
  `${env.NO_PROXY ?? env.no_proxy ?? ""}`
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean),
);
for (const host of ["localhost", "127.0.0.1", "::1"]) noProxy.add(host);
try {
  const localEnvironment = readFileSync(
    path.join(webRoot, ".env.local"),
    "utf8",
  );
  const configuredUrl =
    env.NEXT_PUBLIC_SUPABASE_URL ??
    localEnvironment
      .match(/^NEXT_PUBLIC_SUPABASE_URL\s*=\s*(.+)\s*$/m)?.[1]
      ?.trim()
      .replace(/^['"]|['"]$/g, "");
  if (configuredUrl) noProxy.add(new URL(configuredUrl).hostname);
} catch {
  // A missing or malformed local environment file keeps the existing proxy setup.
}
env.NO_PROXY = [...noProxy].join(",");
env.no_proxy = env.NO_PROXY;
env.http_proxy = env.HTTP_PROXY;
env.https_proxy = env.HTTPS_PROXY;

const nextCli = path.join(
  webRoot,
  "node_modules",
  "next",
  "dist",
  "bin",
  "next",
);
if (!env.NEXT_DIST_DIR) repairMissingDevCss(webRoot);
const child = spawn(
  process.execPath,
  [nextCli, "dev", ...process.argv.slice(2)],
  { cwd: webRoot, env, stdio: "inherit" },
);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}

child.once("error", () => {
  process.exitCode = 1;
});
child.once("exit", (code, signal) => {
  process.exitCode = signal ? 1 : (code ?? 1);
});

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";

export const MERCHANT_USER_AGENT =
  "SignFlowContactBot/0.1 (public business contact discovery; mailto:support@signflow.app)";
type Address = { address: string; family: number };
type Page = {
  status: number;
  text: string;
  contentType: string;
  location: string | null;
};
type Dependencies = {
  resolve: (host: string) => Promise<readonly Address[]>;
  request: (
    url: string,
    address: string,
    signal: AbortSignal,
    maxBytes: number,
  ) => Promise<Page>;
};

export function isPublicMerchantIp(address: string): boolean {
  const version = isIP(address);
  if (version === 6) {
    const segments = new URL(`https://[${address}]/`).hostname
      .slice(1, -1)
      .toLowerCase();
    // Fail closed for the whole special-purpose 2001::/23 and documentation
    // 2001:db8::/32 blocks, including equivalent zero-padded spellings.
    const second = parseInt(segments.split(":")[1] || "0", 16);
    return (
      /^[23]/.test(segments) &&
      !(
        segments.startsWith("2001:") &&
        (second <= 0x1ff || second === 0xdb8)
      ) &&
      !segments.startsWith("2002:") &&
      !segments.startsWith("3fff:")
    );
  }
  if (version !== 4) return false;
  const [a, b, c] = address.split(".").map(Number);
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}

function safeUrl(input: string): URL {
  const url = new URL(input);
  if (
    input.length > 2048 ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    isIP(url.hostname.replace(/^\[|\]$/g, "")) ||
    !url.hostname.includes(".") ||
    /(?:^|\.)(?:localhost|local|internal|test|invalid|onion)$/.test(
      url.hostname,
    )
  )
    throw new Error("MERCHANT_URL_INVALID");
  url.hash = "";
  return url;
}

export function robotsAllows(robots: string, path: string): boolean {
  const normalize = (value: string) =>
    value.replace(/%[a-f0-9]{2}/gi, (encoded) => {
      const character = String.fromCharCode(parseInt(encoded.slice(1), 16));
      return /[A-Za-z0-9._~-]/.test(character)
        ? character
        : encoded.toUpperCase();
    });
  path = normalize(path);
  const groups: Array<{
    agents: string[];
    rules: Array<{ allow: boolean; path: string }>;
  }> = [];
  let group = {
    agents: [] as string[],
    rules: [] as Array<{ allow: boolean; path: string }>,
  };
  for (const line of robots.slice(0, 262144).split(/\r?\n/)) {
    const match = /^\s*([^:#]+)\s*:\s*([^#]*)/.exec(line);
    if (!match) continue;
    const field = match[1]!.trim().toLowerCase(),
      value = match[2]!.trim();
    if (field === "user-agent") {
      if (group.rules.length) {
        groups.push(group);
        group = { agents: [], rules: [] };
      }
      if (value) group.agents.push(value.toLowerCase());
    } else if (
      (field === "allow" || field === "disallow") &&
      group.agents.length &&
      value.startsWith("/")
    ) {
      group.rules.push({ allow: field === "allow", path: value });
    }
  }
  if (group.agents.length) groups.push(group);
  const specific = groups.filter((item) =>
    item.agents.some(
      (agent) => agent !== "*" && "signflowcontactbot".includes(agent),
    ),
  );
  const applicable = specific.length
    ? specific
    : groups.filter((item) => item.agents.includes("*"));
  const matches = applicable
    .flatMap((item) => item.rules)
    .filter((rule) => {
      const pattern = normalize(rule.path)
        .replace(/[.+?^{}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*");
      return new RegExp(`^${pattern}`).test(path);
    })
    .sort(
      (a, b) =>
        b.path.length - a.path.length || Number(b.allow) - Number(a.allow),
    );
  return matches[0]?.allow ?? true;
}

export function createMerchantSiteReader(
  dependencies: Dependencies = {
    resolve: (host) => lookup(host, { all: true, verbatim: true }),
    request: requestPinnedPage,
  },
) {
  async function fetchChecked(
    url: URL,
    signal: AbortSignal,
    bytes: number,
  ): Promise<Page> {
    signal.throwIfAborted();
    const addresses = await dependencies.resolve(url.hostname);
    if (
      !addresses.length ||
      addresses.some((item) => !isPublicMerchantIp(item.address))
    )
      throw new Error("MERCHANT_DNS_NOT_PUBLIC");
    const address =
      addresses.find((item) => item.family === 4) ?? addresses[0]!;
    return dependencies.request(url.href, address.address, signal, bytes);
  }
  async function read(
    input: string,
    requestSignal: AbortSignal,
    depth = 0,
  ): Promise<{
    state: "READY" | "UNAVAILABLE" | "ROBOTS_DENIED";
    html: string;
    url: string;
  }> {
    try {
      if (depth > 2) throw new Error("MERCHANT_REDIRECT_LIMIT");
      const url = safeUrl(input);
      const signal = AbortSignal.any([
        requestSignal,
        AbortSignal.timeout(6_000),
      ]);
      const robotsUrl = new URL("/robots.txt", url.origin);
      const robots = await fetchChecked(robotsUrl, signal, 262_144);
      if (
        robots.status >= 500 ||
        robots.status === 429 ||
        robots.status === 401 ||
        robots.status === 403 ||
        (robots.status >= 300 && robots.status < 400)
      )
        throw new Error("MERCHANT_ROBOTS_UNAVAILABLE");
      if (
        robots.status >= 200 &&
        robots.status < 300 &&
        !robotsAllows(robots.text, url.pathname + url.search)
      )
        return { state: "ROBOTS_DENIED", html: "", url: url.href };
      const page = await fetchChecked(url, signal, 524_288);
      if (page.status >= 300 && page.status < 400 && page.location) {
        const next = safeUrl(new URL(page.location, url).href);
        if (
          next.hostname.replace(/^www\./, "") !==
          url.hostname.replace(/^www\./, "")
        )
          throw new Error("MERCHANT_REDIRECT_ORIGIN_DENIED");
        return read(next.href, requestSignal, depth + 1);
      }
      if (
        page.status < 200 ||
        page.status >= 300 ||
        !/^(?:text\/html|application\/xhtml\+xml)/i.test(page.contentType)
      )
        throw new Error("MERCHANT_PAGE_UNAVAILABLE");
      return { state: "READY", html: page.text, url: url.href };
    } catch {
      requestSignal.throwIfAborted();
      return { state: "UNAVAILABLE", html: "", url: input };
    }
  }
  return { read };
}

function requestPinnedPage(
  urlText: string,
  address: string,
  signal: AbortSignal,
  maxBytes: number,
): Promise<Page> {
  const url = new URL(urlText);
  return new Promise((resolve, reject) => {
    const req = httpsRequest(
      url,
      {
        method: "GET",
        agent: false,
        servername: url.hostname,
        family: isIP(address),
        lookup: (_host, _options, callback) =>
          callback(null, address, isIP(address)),
        headers: {
          "user-agent": MERCHANT_USER_AGENT,
          accept: "text/html,text/plain;q=0.9",
          "accept-encoding": "identity",
        },
        signal,
      },
      (response) => {
        let bytes = 0;
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > maxBytes) {
            response.destroy(new Error("MERCHANT_PAGE_TOO_LARGE"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("error", reject);
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 502,
            text: Buffer.concat(chunks).toString("utf8"),
            contentType: String(response.headers["content-type"] ?? ""),
            location:
              typeof response.headers.location === "string"
                ? response.headers.location
                : null,
          }),
        );
      },
    );
    req.on("error", reject);
    req.end();
  });
}

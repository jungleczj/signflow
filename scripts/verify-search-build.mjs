// Check the actual production HTML locally without a listening port, account or API.
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const site = "https://signflow.cn";
const build = resolve("apps/web", process.env.NEXT_DIST_DIR ?? ".next");
const app = resolve(build, "server/app");
const text = (name) => readFileSync(resolve(app, name), "utf8");
const paths = [...text("sitemap.xml.body").matchAll(/<loc>(.*?)<\/loc>/g)].map(
  ([, loc]) => {
    const url = new URL(loc);
    assert.equal(url.origin, site);
    assert.equal(url.href, site + url.pathname);
    return url.pathname;
  },
);
assert.equal(new Set(paths).size, paths.length);
const robots = text("robots.txt.body");
assert(robots.includes("Sitemap: " + site + "/sitemap.xml"));
const home = execFileSync(
  process.execPath,
  [
    "-e",
    `
global.fetch=async()=>{throw new Error("Offline verification")};
require(process.argv[1]).routeModule.userland.GET().then(async r=>{
  if(r.status!==200)throw new Error("Home status "+r.status);
  process.stdout.write(await r.text())
});`,
    resolve(app, "route.js"),
  ],
  {
    cwd: resolve("apps/web"),
    encoding: "utf8",
    env: { NODE_ENV: "production" },
  },
);
const titles = new Set(),
  descriptions = new Set(),
  links = new Map();
const allowed = new Set(["/opportunities", "/free-trial", "/login"]);
const comparisonHub = "/solutions/compare";
const comparisons = paths.filter((path) =>
  path.startsWith("/solutions/signflow-vs-"),
);
assert(
  paths.includes(comparisonHub) && comparisons.length > 0,
  "missing comparison pages in sitemap",
);
for (const path of paths) {
  assert(
    /^\/(?:privacy|terms|refund|(?:solutions|tools|guides)(?:\/[a-z0-9-]+)?)?$/.test(
      path,
    ),
    path,
  );
  const blocked = [...robots.matchAll(/^Disallow: (.+)$/gm)].some(([, p]) =>
    path.startsWith(p),
  );
  assert(!blocked, path + " blocked by robots.txt");
  const html = path === "/" ? home : text("." + path + ".html");
  const canonical = site + path;
  const one = (pattern, rule) => {
    const hits = [...html.matchAll(pattern)];
    assert.equal(hits.length, 1, path + " " + rule);
    return hits[0][1];
  };
  assert.equal(
    one(/<link rel="canonical" href="([^"]+)"/g, "canonical"),
    canonical,
  );
  assert.match(
    one(/<meta name="robots" content="([^"]+)"/g, "robots"),
    /^index, follow/,
  );
  const title = one(/<title>([^<]+)<\/title>/g, "title");
  const description = one(
    /<meta\s+name="description"\s+content="([^"]+)"/g,
    "description",
  );
  one(/<h1\b/g, "one h1");
  assert(
    !titles.has(title) && !descriptions.has(description),
    path + " duplicate metadata",
  );
  titles.add(title);
  descriptions.add(description);
  assert.equal(
    one(/<meta property="og:url" content="([^"]+)"/g, "og:url"),
    canonical,
  );
  if (/^\/(solutions|guides|tools|$)/.test(path)) {
    const image = new URL(
      one(/<meta property="og:image" content="([^"]+)"/g, "share image"),
    );
    assert.equal(image.origin, site);
    assert(
      existsSync(resolve("apps/web/public", "." + image.pathname)),
      path + " missing image",
    );
    const data = JSON.parse(
      one(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
        "JSON-LD",
      ),
    );
    const types = data["@graph"].map((row) => row["@type"]);
    assert(
      types.includes(path === "/" ? "WebSite" : "BreadcrumbList"),
      path + " navigation metadata",
    );
    if (path.startsWith("/guides/")) assert(types.includes("Article"), path);
    if (path === comparisonHub) {
      const list = data["@graph"].find((row) => row["@type"] === "ItemList");
      assert.deepEqual(
        list?.itemListElement.map((item) => item.url).sort(),
        comparisons.map((p) => site + p).sort(),
        path + " ItemList must match the comparison URLs in sitemap.xml",
      );
    }
    if (comparisons.includes(path)) {
      const trail = data["@graph"].find(
        (row) => row["@type"] === "BreadcrumbList",
      );
      assert.deepEqual(
        trail.itemListElement.slice(-2).map((item) => item.item),
        [site + comparisonHub, canonical],
        path + " breadcrumb must lead through the comparison directory",
      );
    }
    assert(html.includes("/seo/analytics.js"), path + " consent missing");
  }
  const outbound = new Set();
  for (const [, href] of html.matchAll(/<a\b[^>]*?\bhref="(\/[^"]*)"/g)) {
    const target = new URL(href, site).pathname;
    if (allowed.has(target)) continue;
    assert(paths.includes(target), path + " unexpected local link " + target);
    outbound.add(target);
  }
  links.set(path, outbound);
}
for (const path of comparisons)
  assert(
    links.get(comparisonHub).has(path),
    "missing comparison link to " + path,
  );
const reached = new Set(["/"]);
for (const path of reached)
  for (const next of links.get(path)) reached.add(next);
assert.deepEqual(
  paths.filter((path) => !reached.has(path)),
  [],
  "orphan pages",
);
assert(text("login.html").includes("noindex"));
const rss = text("guides/feed.xml.body");
const published = [...rss.matchAll(/<guid[^>]*>(.+?)<\/guid>/g)].map(
  ([, url]) => url,
);
assert.deepEqual(
  published.sort(),
  paths
    .filter((p) => p.startsWith("/guides/"))
    .map((p) => site + p)
    .sort(),
);
const manifest = createRequire(import.meta.url)(
  resolve(build, "routes-manifest.json"),
);
assert(
  manifest.redirects.some(
    (r) =>
      r.source === "/blog" &&
      r.destination === "/guides" &&
      r.statusCode === 308,
  ),
);
console.log(
  JSON.stringify({
    pages: paths.length,
    discoveredFromHome: reached.size,
    uniqueTitles: titles.size,
    uniqueDescriptions: descriptions.size,
    feed: published.length,
    links: [...links.values()].reduce((n, x) => n + x.size, 0),
  }),
);

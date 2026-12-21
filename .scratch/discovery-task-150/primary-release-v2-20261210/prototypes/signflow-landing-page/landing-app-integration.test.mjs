import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";

const repositoryRoot = new URL("../../", import.meta.url);

async function read(relativePath) {
  return readFile(new URL(relativePath, repositoryRoot), "utf8");
}

const acceptedLandingSha256 =
  "74891051d7c11c4439021a248e8977ba01a2a194e6ba1b3e836083de2cd15977";

test("the Product Owner-approved landing artifact is byte-frozen", async () => {
  const landing = await read("prototypes/signflow-landing-page/index.html");
  const actualSha256 = createHash("sha256").update(landing).digest("hex");

  assert.equal(
    actualSha256,
    acceptedLandingSha256,
    "Landing-page content changed. Do not update this hash without new written Product Owner approval.",
  );
});

test("the landing page, authentication surface, application shell, and app icon share the exact compact transparent A-06 SignFlow mark", async () => {
  const [
    landing,
    runtimeRoute,
    login,
    shell,
    appStyles,
    mark,
    landingMark,
    appIcon,
  ] = await Promise.all([
    read("prototypes/signflow-landing-page/index.html"),
    read("apps/web/app/route.ts"),
    read("apps/web/app/login/page.tsx"),
    read("apps/web/app/application-shell.tsx"),
    read("apps/web/app/globals.css"),
    read("apps/web/public/brand/signflow-mark.svg"),
    read("prototypes/signflow-landing-page/assets/signflow-mark.svg"),
    read("apps/web/app/icon.svg"),
  ]);

  assert.match(mark, /data-logo-variant="A-06-compact-transparent"/);
  assert.doesNotMatch(mark, /<rect/);
  assert.match(
    mark,
    /data-logo-variant="A-06-compact-transparent" color="#000"/,
  );
  assert.equal(landingMark, mark);
  assert.equal(appIcon, mark);
  assert.match(
    landing,
    /<img[\s\S]+src="assets\/signflow-mark\.svg\?v=20260908-a06-compact-transparent"[\s\S]+aria-hidden="true"/,
  );
  assert.match(runtimeRoute, /public", "landing", "index\.html"/);
  assert.match(shell, /className="brand-mark"/);
  assert.match(shell, /src="\/brand\/signflow-mark\.svg"/);
  assert.match(login, /src="\/brand\/signflow-mark\.svg"/);
  assert.match(login, />signflow<\/span>/);
  assert.doesNotMatch(appStyles, /background:[^;]+signflow-mark/);
  assert.doesNotMatch(appStyles, /mask:[^;]+signflow-mark/);
});

test("the accepted landing keeps the approved opportunity CTA and login gate", async () => {
  const landing = await read("prototypes/signflow-landing-page/index.html");

  assert.match(
    landing,
    /class="button light" href="#access" data-access-open>Explore opportunities</,
  );
  assert.doesNotMatch(landing, />See how it works</);
  assert.doesNotMatch(landing, />Open the workspace</);
  assert.doesNotMatch(landing, /class="nav-access"/);
  assert.match(
    landing,
    /<div class="footer-col">[\s\S]*<strong>Company<\/strong>[\s\S]*data-access-open>Sign in<\/a>/,
  );
});

test("the accepted landing is served unchanged in appearance by the first-party Next root route", async () => {
  const [route, config, middleware] = await Promise.all([
    read("apps/web/app/route.ts"),
    read("apps/web/next.config.ts"),
    read("apps/web/middleware.ts"),
  ]);

  assert.match(route, /public", "landing", "index\.html"/);
  assert.match(route, /new Response\(serverIntegratedLanding/);
  assert.match(route, /href="\/opportunities"/);
  assert.doesNotMatch(route, /<main|<h1|Qualify real opportunities/);
  assert.match(config, /source: "\/landing\/index\.html"/);
  assert.doesNotMatch(config, /source: "\/landing\/:path\*"/);
  assert.match(middleware, /landing\/assets\//);
});

test("development and production Next servers never share build output", async () => {
  const [config, gitignore] = await Promise.all([
    read("apps/web/next.config.ts"),
    read(".gitignore"),
  ]);

  assert.match(config, /distDir:\s*process\.env\.NEXT_DIST_DIR\s*\?\?/);
  assert.match(
    config,
    /process\.env\.NODE_ENV\s*===\s*["']development["']\s*\?\s*["']\.next-dev["']\s*:\s*["']\.next["']/,
  );
  assert.match(gitignore, /^\.next-dev\/$/m);
  assert.match(gitignore, /^\.next-\*\/$/m);
});

test("the server mirror remains byte-identical to the accepted landing source", async () => {
  const [acceptedLanding, serverMirror] = await Promise.all([
    read("prototypes/signflow-landing-page/index.html"),
    read("apps/web/public/landing/index.html"),
  ]);

  assert.equal(serverMirror, acceptedLanding);
});

test("authentication is presented only as a landing-page dialog", async () => {
  const [landing, workspace] = await Promise.all([
    read("prototypes/signflow-landing-page/index.html"),
    read("apps/web/app/opportunities/opportunity-workspace.tsx"),
  ]);

  assert.match(landing, /<dialog[^>]+id="access-dialog"/);
  assert.match(
    landing,
    /<div class="footer-col">[\s\S]*<a href="#access" data-access-open>Sign in<\/a>/,
  );
  assert.doesNotMatch(landing, /class="nav-access"/);
  assert.match(
    landing,
    /<iframe[^>]+title="Sign in to SignFlow with Google or email"/,
  );
  assert.doesNotMatch(workspace, /href="\/login/);
});

test("the workspace logo returns to the existing public landing page", async () => {
  const workspace = await read("apps/web/app/application-shell.tsx");

  assert.match(workspace, /<Link[^>]+className="brand"[^>]+href="\/"[^>]*>/);
  assert.match(workspace, /aria-label="Back to SignFlow home"/);
});

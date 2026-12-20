import "server-only";

import { arch, platform } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

import { CJK_FONT_PATH } from "./print-payload";

// Vercel has no Playwright browser cache. Share only the cold-start extraction,
// never a browser or a cookie jar between signing requests.
let executable: Promise<string> | undefined;
async function printBrowser() {
  if (process.env.VERCEL !== "1" || platform() !== "linux") {
    return chromium.launch({ headless: true, args: ["--no-sandbox"] });
  }
  if (arch() !== "x64") throw new Error("PROPOSAL_PDF_BROWSER_UNSUPPORTED");
  executable ??= import("@sparticuz/chromium")
    .then(({ default: bundled }) => bundled.executablePath())
    .catch(() => {
      executable = undefined;
      throw new Error("PROPOSAL_PDF_UNPACK_FAILED");
    });
  return chromium.launch({
    headless: true,
    executablePath: await executable,
    args: [
      "--no-sandbox",
      "--no-zygote",
      "--single-process",
      "--disable-dev-shm-usage",
    ],
  });
}

/** Render the standalone Proposal print HTML through Chromium's print engine. */
export async function renderProposalPrintPdf(
  html: string,
  origin: string,
): Promise<ArrayBuffer> {
  const browser = await printBrowser();
  try {
    // The iframe must load at the same size it will have on the printed page.
    // If it first loads in screen layout, Google Maps keeps the narrower canvas
    // and leaves the rest of the frame grey after print CSS expands it.
    const page = await browser.newPage({
      viewport: { width: 816, height: 1056 },
      deviceScaleFactor: 1,
    });
    await page.emulateMedia({ media: "print" });
    // Use the app origin for its fonts and CSS in a fresh, unauthenticated
    // context. The submitted HTML cannot run scripts or navigate the page.
    const site = new URL(origin).origin;
    const documentUrl = `${site}/__proposal_print__`;
    let served = false;
    await page.route("**/*", (route) => {
      const request = route.request();
      // The print weights ship with the function. Do not depend on a
      // second trip through the public CDN to lay out every page.
      const url = new URL(request.url());
      if (
        request.resourceType() === "font" &&
        url.origin === site &&
        (/^\/fonts\/inter\/inter-[4567]00\.ttf$/.test(url.pathname) ||
          url.pathname === CJK_FONT_PATH)
      ) {
        return route
          .fulfill({
            path: join(process.cwd(), "public", url.pathname),
            contentType: url.pathname.endsWith(".woff2")
              ? "font/woff2"
              : "font/ttf",
          })
          .catch(() => route.continue());
      }
      if (
        !request.isNavigationRequest() ||
        request.frame() !== page.mainFrame()
      )
        return route.continue();
      if (served || request.url() !== documentUrl) return route.abort();
      served = true;
      return route.fulfill({
        contentType: "text/html; charset=utf-8",
        headers: {
          "content-security-policy": [
            "default-src 'none'",
            "base-uri 'self'",
            `style-src 'unsafe-inline' ${site}/_next/static/`,
            `font-src data: ${site}/_next/static/ ${site}/fonts/`,
            `img-src data: ${site}/_next/static/ ${site}/project-assets/ ${site}/brand/`,
            "frame-src https://www.google.com/maps https://www.google.com/maps/embed/v1/place",
            "form-action 'none'",
          ].join("; "),
          "referrer-policy": "no-referrer",
        },
        body: html,
      });
    });
    await page.goto(documentUrl, { waitUntil: "domcontentloaded" });
    await page.evaluate(async () => {
      // Old editor tabs may still submit external stylesheet links.
      await Promise.all(
        Array.from(
          document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
        ).map(
          (link) =>
            new Promise<void>((resolve) => {
              if (link.sheet) {
                resolve();
                return;
              }
              let settled = false;
              const finish = () => {
                if (settled) return;
                settled = true;
                resolve();
              };
              link.addEventListener("load", finish, { once: true });
              link.addEventListener("error", finish, { once: true });
              window.setTimeout(finish, 5000);
            }),
        ),
      );
      if (
        Array.from(
          document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
        ).some((link) => !link.sheet || !link.sheet.cssRules.length)
      ) {
        throw new Error("PROPOSAL_STYLES_MISSING");
      }
      // The CJK face shares the `Inter` family with a unicode-range for CJK
      // code points. Chromium only downloads a @font-face when layout actually
      // selects it, and the seller's page renders fine without layout ever
      // choosing the CJK face (the server has no system CJK font, so the glyph
      // would be tofu). `document.fonts.ready` does NOT pull in an unselected
      // face, so the Noto woff2 never loads and Chinese prints as boxes. Force
      // every declared face to load before generating the PDF. Failures are
      // swallowed: a missing display font must not block the whole print.
      if (typeof document.fonts?.load === "function") {
        await Promise.all(
          Array.from(document.fonts).map((face) =>
            face.load().catch(() => undefined),
          ),
        );
      }
      if (document.fonts?.ready) await document.fonts.ready;
      const waitForImage = (
        image: HTMLImageElement | SVGImageElement,
      ): Promise<void> =>
        new Promise<void>((resolve) => {
          const isReady = () =>
            image instanceof HTMLImageElement
              ? image.complete
              : // SVG <image> has no `complete`; once its href is set to a
                // data URL the browser decodes it synchronously enough for
                // print, so only guard against an unresolved blob URL.
                !String(image.getAttribute("href") ?? "").startsWith("blob:");
          if (isReady()) {
            resolve();
            return;
          }
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            resolve();
          };
          image.addEventListener("load", finish, { once: true });
          image.addEventListener("error", finish, { once: true });
          window.setTimeout(finish, 5000);
        });
      await Promise.all([
        ...Array.from(document.images).map(waitForImage),
        ...Array.from(
          document.querySelectorAll<SVGImageElement>("svg image"),
        ).map(waitForImage),
      ]);
      if (
        Array.from(
          document.querySelectorAll<HTMLImageElement>(
            "[data-proposal-page] img",
          ),
        ).some((image) => !image.naturalWidth)
      ) {
        throw new Error("PROPOSAL_IMAGE_MISSING");
      }
    });
    // The site map is an iframe. A seller can sign immediately after opening
    // the page, so the archive path must not trust browser timing: wait until
    // Google Maps has rendered a full-size canvas and its tile images are
    // complete before generating the PDF.
    await Promise.all(
      page
        .frames()
        .filter((frame) => frame !== page.mainFrame())
        .map(async (frame) => {
          await frame
            .waitForLoadState("load", { timeout: 20_000 })
            .catch(() => undefined);
          await frame
            .waitForFunction(
              () => {
                const map = document.querySelector<HTMLElement>(".gm-style");
                if (!map) return false;
                const bounds = map.getBoundingClientRect();
                if (
                  bounds.width < window.innerWidth * 0.8 ||
                  bounds.height < window.innerHeight * 0.8
                ) {
                  return false;
                }
                const tiles = Array.from(document.querySelectorAll("img"));
                return tiles.length > 0 && tiles.every((tile) => tile.complete);
              },
              null,
              { timeout: 20_000 },
            )
            .catch(() => undefined);
        }),
    );
    await page
      .waitForLoadState("networkidle", { timeout: 8_000 })
      .catch(() => undefined);
    await page.waitForTimeout(2_000);
    await Promise.all(
      page
        .frames()
        .filter((frame) => frame !== page.mainFrame())
        .map((frame) =>
          frame
            .evaluate(() => {
              window.dispatchEvent(new Event("resize"));
              const maps = (
                window as unknown as {
                  google?: { maps?: { event?: { triggerResize: () => void } } };
                }
              ).google?.maps;
              maps?.event?.triggerResize();
            })
            .catch(() => undefined),
        ),
    );
    await page.waitForTimeout(1_200);
    const pdf = await page.pdf({
      format: "Letter",
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    return pdf.buffer.slice(
      pdf.byteOffset,
      pdf.byteOffset + pdf.byteLength,
    ) as ArrayBuffer;
  } finally {
    await browser.close();
  }
}

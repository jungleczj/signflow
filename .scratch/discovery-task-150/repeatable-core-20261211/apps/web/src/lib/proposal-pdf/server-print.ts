import "server-only";

import { chromium } from "playwright";

/** Render the standalone Proposal print HTML through Chromium's print engine. */
export async function renderProposalPrintPdf(
  html: string,
): Promise<ArrayBuffer> {
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox"],
  });
  try {
    // The iframe must load at the same size it will have on the printed page.
    // If it first loads in screen layout, Google Maps keeps the narrower canvas
    // and leaves the rest of the frame grey after print CSS expands it.
    const page = await browser.newPage({
      viewport: { width: 816, height: 1056 },
      deviceScaleFactor: 1,
    });
    await page.emulateMedia({ media: "print" });
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    await page.evaluate(async () => {
      // The serialized document keeps the original stylesheet links. They
      // must be applied before measuring the print layout.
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

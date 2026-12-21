/**
 * Serialize the Proposal editor exactly as the seller sees it. The server then
 * prints this document with Chromium, so the archived PDF uses the same DOM,
 * CSS, fonts and print stylesheet as the seller's Export PDF flow.
 *
 * Cloning the whole document (instead of only the page nodes) matters: layout
 * depends on html/body attributes, theme variables, global styles, web fonts
 * and ancestor wrappers. Dropping any of those changes the printed result.
 */

/** Self-hosted Simplified Chinese face used only for CJK code points in print. */
export const CJK_FONT_PATH =
  "/fonts/cjk/noto-sans-sc-chinese-simplified-400-normal.woff2";

const CJK_UNICODE_RANGE =
  "U+2E80-2EFF, U+2F00-2FDF, U+3000-303F, U+31C0-31EF, U+3200-33FF, U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF, U+FE30-FE4F, U+FF00-FFEF, U+20000-2FA1F";

/**
 * CJK @font-face rules for print. Each weight is declared explicitly: Chromium
 * prefers Inter's exact-weight face over a `100 900` range face for body text,
 * so a range declaration is never selected for Chinese and prints as tofu.
 * An exact weight declared after Inter's face wins for CJK code points while
 * Latin still uses Inter, keeping the frozen layout identical.
 */
export function cjkFontFaceRules(): string[] {
  return [400, 500, 600, 700].map(
    (weight) =>
      `@font-face { font-family: "Inter"; font-style: normal; font-weight: ${weight}; font-display: swap; src: url("${CJK_FONT_PATH}") format("woff2"); unicode-range: ${CJK_UNICODE_RANGE}; }`,
  );
}

export async function buildProposalPrintHtml(
  root: HTMLElement,
): Promise<string> {
  const pages = Array.from(
    root.querySelectorAll<HTMLElement>("[data-proposal-page]"),
  );
  if (!pages.length) throw new Error("PROPOSAL_PAGES_MISSING");

  // Spec diagrams finish asynchronously. If the seller signs immediately,
  // their <image> nodes may not exist yet when we freeze the page. Give the
  // live DOM a short, bounded window to paint every proposal image before we
  // serialize it.
  await waitForProposalReady(root);
  if (root.getAttribute("aria-busy") === "true")
    throw new Error("PROPOSAL_SPECIFICATIONS_LOADING");

  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  freezeProposalStyles(clone);

  // Interactive chrome is not part of the exported proposal. Remove it from
  // the clone so an open menu or signature dialog cannot leak into the PDF.
  clone
    .querySelectorAll(
      'script, noscript, nextjs-portal, link[rel="preload"], link[rel="modulepreload"], [data-nextjs-dialog-overlay], [data-signature-overlay], [aria-modal="true"], [role="dialog"], [role="menu"]',
    )
    .forEach((node) => node.remove());

  // The seller's editor renders the client's signature as a live preview once
  // they sign. The frozen proposal must NOT bake it in: the executed document
  // is produced by stamping the client's mark over the original later, so
  // keeping it here would draw the signature twice. Reset the client date label
  // to the plain placeholder for the same reason.
  clone
    .querySelectorAll("[data-client-signature-preview]")
    .forEach((node) => node.remove());
  clone.querySelectorAll("[data-client-signature-date]").forEach((node) => {
    node.textContent = "Date";
  });

  // A map iframe or image may still be lazy outside the visible preview.
  clone
    .querySelectorAll('[loading="lazy"]')
    .forEach((node) => node.setAttribute("loading", "eager"));

  // The archived PDF is rendered in a different browser session. Inline every
  // image the seller can see, including authenticated asset routes, so the
  // server does not need the seller's cookies to reproduce the page.
  await inlineProposalImages(root, clone);
  const signPinMaskDataUrl = await fetchSignPinMaskDataUrl();

  // Google Maps sizes its canvas when the iframe is created. Give the cloned
  // iframe the final print dimensions up front; otherwise it loads narrow and
  // leaves a grey area after print CSS expands the frame.
  clone.querySelectorAll("[data-proposal-page] iframe").forEach((frame) => {
    frame.setAttribute("width", String(PRINT_MAP_WIDTH_PX));
    frame.setAttribute("height", String(PRINT_MAP_HEIGHT_PX));
    (frame as HTMLElement).style.width = `${PRINT_MAP_WIDTH_PX}px`;
    (frame as HTMLElement).style.height = `${PRINT_MAP_HEIGHT_PX}px`;
  });

  const head = clone.querySelector("head");
  if (!head) throw new Error("PROPOSAL_PRINT_HEAD_MISSING");

  head.querySelector("base")?.remove();
  const base = document.createElement("base");
  base.setAttribute("href", window.location.origin);
  head.prepend(base);

  const printRules = document.createElement("style");
  printRules.textContent = [
    "@page { size: letter; margin: 0; }",
    "html, body { background: #fff !important; }",
    "*, *::before, *::after { -webkit-print-color-adjust: exact; print-color-adjust: exact; }",
    // The server prints in a fresh, unauthenticated Chromium with no system
    // CJK fonts, so Chinese proposal text (project names, addresses, notes)
    // renders as tofu boxes. Register the self-hosted Simplified Chinese face
    // on the same `Inter` family with a unicode-range: Chromium keeps Inter
    // for all Latin glyphs and only uses this face for CJK code points, so the
    // frozen layout and typography stay identical while Chinese becomes legible.
    ...cjkFontFaceRules(),
    // The signage pins use the editor's own CSS mask asset. The archived PDF is
    // rendered in a fresh browser session, so inline that exact asset instead
    // of re-creating the pin shape here. Without it Chromium keeps the label
    // but drops the waterdrop marker.
    signPinMaskDataUrl
      ? `.sign-pin-waterdrop { -webkit-mask: url("${signPinMaskDataUrl}") center / auto 112% no-repeat !important; mask: url("${signPinMaskDataUrl}") center / auto 112% no-repeat !important; }`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
  head.appendChild(printRules);

  return `<!doctype html>\n${clone.outerHTML}`;
}

// A deployment can retire a CSS chunk while the seller still has this
// proposal open. Freeze the rules already applied to that exact document,
// in cascade order, before the clone's interactive elements are removed.
function freezeProposalStyles(clone: HTMLElement) {
  const selector = 'link[rel="stylesheet"]';
  const originals = document.querySelectorAll<HTMLLinkElement>(selector);
  clone.querySelectorAll<HTMLLinkElement>(selector).forEach((copy, index) => {
    const link = originals[index];
    const url = new URL(link.href);
    if (
      link.disabled ||
      url.origin !== window.location.origin ||
      !url.pathname.startsWith("/_next/static/")
    ) {
      copy.remove();
      return;
    }
    const rules = link.sheet?.cssRules;
    if (!rules?.length) throw new Error("PROPOSAL_STYLES_MISSING");
    const style = document.createElement("style");
    style.setAttribute("data-proposal-print-css", "");
    if (link.media) style.media = link.media;
    style.textContent = Array.from(rules, (rule) => rule.cssText)
      .join("\n")
      .replace(/<\/style/gi, "<\\/style");
    copy.replaceWith(style);
  });
}

/** 816px Letter page, 44px side padding, 150px detail column, 10px gap. */
const PRINT_MAP_WIDTH_PX = 816 - 44 * 2 - 150 - 10;
const PRINT_MAP_HEIGHT_PX = 360;

const IMAGE_SETTLE_TIMEOUT_MS = 4_000;

/**
 * Wait until every asynchronous component inside the proposal has settled
 * before freezing it for the archive:
 *  - HTML mockup <img> nodes are decoded;
 *  - SVG spec-diagram <image> nodes have a usable href (a real asset URL or
 *    an inlined data URL — a bare `blob:` href is still acceptable here because
 *    `inlineProposalImages` replaces it with the source asset bytes);
 *  - the `Loading artwork…` placeholder has been swapped for the real image.
 *
 * Uses a MutationObserver so React can finish its async artwork effect, with a
 * bounded deadline so a broken asset can never block signing indefinitely.
 */
async function waitForProposalReady(root: HTMLElement): Promise<void> {
  const isDecoded = (image: HTMLImageElement | SVGImageElement): boolean => {
    if (image instanceof HTMLImageElement) return image.complete;
    const href =
      image.getAttribute("href") ?? image.getAttribute("xlink:href") ?? "";
    return Boolean(href);
  };
  const hasPlaceholder = () =>
    Array.from(root.querySelectorAll("text")).some((node) =>
      (node.textContent ?? "").includes("Loading artwork"),
    );
  const isSettled = (): boolean => {
    if (hasPlaceholder()) return false;
    return Array.from(
      root.querySelectorAll<HTMLImageElement | SVGImageElement>(
        "[data-proposal-page] img, [data-proposal-page] svg image",
      ),
    ).every(isDecoded);
  };

  if (isSettled()) return;
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      observer.disconnect();
      window.clearInterval(tick);
      window.clearTimeout(timeout);
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (isSettled()) finish();
    });
    observer.observe(root, { childList: true, subtree: true });
    const tick = window.setInterval(() => {
      if (isSettled()) finish();
    }, 120);
    const timeout = window.setTimeout(finish, IMAGE_SETTLE_TIMEOUT_MS);
  });
}

/**
 * Credentials mode for inlining a proposal image. Same-origin asset proxies
 * need the seller's session cookie, so they must send credentials. Signed
 * storage URLs are public-by-token and answer with `Access-Control-Allow-
 * Origin: *`; sending credentials makes the browser reject the response as a
 * CORS failure and leaves the image un-inlined, which later fails the print
 * gate with PROPOSAL_IMAGE_MISSING.
 */
export function imageFetchCredentials(
  source: string,
  baseUrl: string,
  origin: string,
): RequestCredentials {
  try {
    return new URL(source, baseUrl).origin === origin ? "include" : "omit";
  } catch {
    // A malformed URL cannot be a same-origin asset; fetch it without cookies.
    return "omit";
  }
}

/**
 * Longest edge, in pixels, kept when an image is inlined into the print HTML.
 * Proposal mockups are rendered at a few hundred CSS pixels on a Letter page,
 * so a 1024px source already exceeds the print resolution. Stored originals can
 * be several megabytes; inlining them verbatim as base64 makes the serialized
 * document exceed the server's 8 MB body cap and fails signing. Downscaling
 * only the frozen copy leaves the approved master and its hash untouched.
 */
export const INLINE_IMAGE_MAX_EDGE_PX = 1024;
const INLINE_IMAGE_MIME = "image/webp";
const INLINE_IMAGE_QUALITY = 0.82;

/**
 * Pure sizing helper: return the dimensions an image should be redrawn at, or
 * null when it already fits and must be left byte-for-byte unchanged. Keeps the
 * aspect ratio and never enlarges an image.
 */
export function imageInlineTargetSize(
  width: number,
  height: number,
  maxEdge: number = INLINE_IMAGE_MAX_EDGE_PX,
): { width: number; height: number } | null {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    !Number.isFinite(maxEdge) ||
    maxEdge <= 0
  )
    return null;
  if (width <= maxEdge && height <= maxEdge) return null;
  const scale = maxEdge / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Decode an image blob and, only when it is larger than the print needs,
 * redraw it into a compact data URL. WebP keeps transparency (logos, sign
 * pins). Any decode/encode failure returns the original bytes so a single
 * unusual asset can never break proposal PDF generation.
 */
async function inlineImageAsCompactDataUrl(blob: Blob): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return blobToDataUrl(blob);
  }
  const target = imageInlineTargetSize(bitmap.width, bitmap.height);
  if (!target) {
    bitmap.close();
    return blobToDataUrl(blob);
  }
  try {
    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return blobToDataUrl(blob);
    }
    context.drawImage(bitmap, 0, 0, target.width, target.height);
    const compact = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, INLINE_IMAGE_MIME, INLINE_IMAGE_QUALITY),
    );
    bitmap.close();
    return compact?.size && compact.size < blob.size
      ? await blobToDataUrl(compact)
      : await blobToDataUrl(blob);
  } catch {
    bitmap.close();
    return blobToDataUrl(blob);
  }
}

async function inlineProposalImages(
  root: HTMLElement,
  clone: HTMLElement,
): Promise<void> {
  const originals = Array.from(
    root.querySelectorAll<HTMLElement>("img, image"),
  );
  const copies = Array.from(
    clone.querySelectorAll<HTMLElement>(
      "[data-proposal-page] img, [data-proposal-page] image",
    ),
  );
  await Promise.all(
    copies.map(async (copy) => {
      const copySource = imageSource(copy);
      if (!copySource || copySource.startsWith("data:")) return;
      // Match by URL instead of DOM order: the cloned document also contains
      // toolbar/branding images, so index-based pairing can inline the wrong
      // asset and leave the proposal images broken in the archived PDF.
      const original = originals.find(
        (image) =>
          imageSources(image).includes(copySource) ||
          imageSources(image).includes(
            image.getAttribute("data-artwork-source") ?? "",
          ),
      );

      // Spec diagrams render into SVG <image href="blob:...">. Blob URLs are
      // scoped to the seller's render process and may already be revoked, so
      // they cannot survive the fresh server-side print session. Prefer the
      // real asset URL recorded on data-artwork-source, then the live image's
      // resolved src, and only fall back to the (possibly dead) blob URL.
      const artworkSource =
        (original ?? copy).getAttribute("data-artwork-source") ?? "";
      const resolvedSource =
        (original as HTMLImageElement | undefined)?.currentSrc ?? "";
      const candidates = [
        artworkSource,
        resolvedSource,
        copySource,
      ].filter(
        (candidate) => candidate && !candidate.startsWith("data:"),
      );

      for (const source of candidates) {
        try {
          // Signed storage URLs are public-by-token and return
          // `Access-Control-Allow-Origin: *`. `credentials: "include"` makes
          // the browser reject that wildcard response as a CORS failure, so
          // the artwork never gets inlined. Send credentials only to our own
          // origin (the authenticated asset proxy); signed URLs carry their
          // authorization in the URL itself.
          const response = await fetch(source, {
            cache: "force-cache",
            credentials: imageFetchCredentials(
              source,
              window.location.href,
              window.location.origin,
            ),
          });
          if (!response.ok) continue;
          const blob = await response.blob();
          if (!blob.size) continue;
          // Full-resolution mockups are multi-megabyte PNGs. Inlining them
          // verbatim as base64 can push the serialized proposal past the
          // server's body cap and break signing; shrink the frozen copy to
          // print resolution before embedding it.
          const dataUrl = await inlineImageAsCompactDataUrl(blob);
          if (copy.tagName.toLowerCase() === "image") {
            copy.setAttribute("href", dataUrl);
            copy.setAttribute("xlink:href", dataUrl);
          } else {
            copy.setAttribute("src", dataUrl);
            copy.removeAttribute("srcset");
          }
          return;
        } catch {
          // Try the next candidate. A revoked blob URL must not strand the
          // proposal image when the original asset is still reachable.
        }
      }
      // Keep the original URL if none could be inlined; the server may still
      // be able to load a public asset directly.
    }),
  );
}

function imageSource(image: HTMLElement): string {
  return (
    image.getAttribute("href") ??
    image.getAttribute("xlink:href") ??
    image.getAttribute("src") ??
    ""
  );
}

function imageSources(image: HTMLElement): string[] {
  const htmlImage = image as HTMLImageElement;
  return [
    image.getAttribute("href") ?? "",
    image.getAttribute("xlink:href") ?? "",
    htmlImage.getAttribute("src") ?? "",
    htmlImage.currentSrc ?? "",
  ].filter(Boolean);
}

async function fetchSignPinMaskDataUrl(): Promise<string | null> {
  try {
    const response = await fetch("/project-assets/sign-waterdrop-mask.png", {
      cache: "force-cache",
      credentials: "include",
    });
    if (!response.ok) return null;
    return await blobToDataUrl(await response.blob());
  } catch {
    return null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () =>
      reject(reader.error ?? new Error("IMAGE_READ_FAILED"));
    reader.readAsDataURL(blob);
  });
}

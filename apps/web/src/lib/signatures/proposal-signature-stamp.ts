import { BlendMode, PDFDocument, StandardFonts, rgb } from "pdf-lib";

/**
 * Draw the client's signature into the same client-signature area the seller
 * sees on the frozen proposal. Used by the signing preview and by the executed
 * PDF so both show the exact same mark in the exact same place.
 */
const REFERENCE_PAGE_WIDTH = 612;
const REFERENCE_PAGE_HEIGHT = 792;
const CLIENT_SIGNATURE_X_PT = 45;
// The seller column renders `Date 12/1/2026` as one inline string starting at
// the column edge; the client column only has the literal `Date`, so the
// stamped value must start just after that label (measured from the printed
// PDF: `Date` ends at x≈37.8pt and the seller date starts at x≈335.6pt vs its
// column edge 316.5pt, i.e. ~19pt in, so use the column edge + label width).
const CLIENT_SIGNATURE_DATE_X_PT = 40;
// The signature rule is pinned to the bottom of the frozen proposal page with
// `margin-top: auto`, so its position is stable regardless of how much content
// the terms page holds. Measured from the real Letter PDF: the rule sits at
// 534pt from the top, i.e. 258pt from the bottom. The seller's signature image
// floats 6px above that rule (44px tall, 816px page → 0.75pt/px), so the drawn
// image bottom must start just above the 258pt rule, not on the caption below.
const CLIENT_SIGNATURE_RULE_BOTTOM_PT = 258;
const CLIENT_SIGNATURE_GAP_PT = 4.5;
const CLIENT_SIGNATURE_BOTTOM_PT =
  CLIENT_SIGNATURE_RULE_BOTTOM_PT + CLIENT_SIGNATURE_GAP_PT;
const CLIENT_SIGNATURE_MAX_WIDTH_PT = 250;
const CLIENT_SIGNATURE_MAX_HEIGHT_PT = 33;
// Measured from the frozen proposal PDF: the seller-side `<small>` date line
// (and the client-side `Date` label left in the frozen page) has its text
// baseline at 208.19pt from the bottom (word bbox yMax 583.81pt from the top
// on a 792pt page). Keep the stamped value on that exact baseline so both
// dates sit on the same line instead of the stamped value appearing lower.
const CLIENT_SIGNATURE_DATE_Y_PT = 208.19;
// Matches the seller-side CSS (10px on an 816px page printed to Letter).
const CLIENT_SIGNATURE_DATE_SIZE_PT = 7.5;

export type StampedProposalPdf = Readonly<{
  bytes: Uint8Array;
  pageNumber: number;
}>;

/**
 * @param fontBytes Optional Inter TTF bytes so the stamped date uses the exact
 * same typeface as the seller-side DOM. When omitted, Helvetica is used (tests
 * and callers that cannot load a font).
 */
export async function stampClientSignatureIntoProposalPdf(
  pdfBytes: Uint8Array | ArrayBuffer,
  signatureDataUrl: string,
  signedAt: string = new Date().toISOString(),
  fontBytes?: Uint8Array,
): Promise<StampedProposalPdf> {
  const image = signatureDataUrl.match(
    /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/,
  );
  if (!image) throw new Error("SIGNATURE_STAMP_IMAGE_INVALID");

  const pdf = await PDFDocument.load(pdfBytes);
  const pages = pdf.getPages();
  const pageIndex = pages.length - 1;
  if (pageIndex < 0) throw new Error("SIGNATURE_STAMP_PAGE_MISSING");

  const bytes = base64ToBytes(image[2] ?? "");
  const signature =
    image[1] === "png"
      ? await pdf.embedPng(bytes)
      : await pdf.embedJpg(bytes);

  const page = pages[pageIndex];
  if (!page) throw new Error("SIGNATURE_STAMP_PAGE_MISSING");
  const pageSize = page.getSize();
  const scaleX = pageSize.width / REFERENCE_PAGE_WIDTH;
  const scaleY = pageSize.height / REFERENCE_PAGE_HEIGHT;
  const imageScale = Math.min(
    (CLIENT_SIGNATURE_MAX_WIDTH_PT * scaleX) / signature.width,
    (CLIENT_SIGNATURE_MAX_HEIGHT_PT * scaleY) / signature.height,
  );

  page.drawImage(signature, {
    x: CLIENT_SIGNATURE_X_PT * scaleX,
    y: CLIENT_SIGNATURE_BOTTOM_PT * scaleY,
    width: Math.max(1, signature.width * imageScale),
    height: Math.max(1, signature.height * imageScale),
    // Hand-drawn and uploaded signatures have an opaque white canvas
    // background. Multiply keeps only the dark ink and lets the signature
    // line show through instead of being covered by a white rectangle.
    blendMode: BlendMode.Multiply,
  });

  const signedDate = new Date(signedAt);
  const dateLabel = Number.isNaN(signedDate.getTime())
    ? ""
    : signedDate.toLocaleDateString("en-US");
  if (dateLabel) {
    let font;
    if (fontBytes?.length) {
      // fontkit v2 exposes its API as named exports (no default export under
      // ESM), and its layout types are structurally narrower than pdf-lib's
      // Fontkit interface; the runtime API is compatible.
      const fontkitModule = await import("fontkit");
      // CJS builds expose the API under `default`, ESM builds as named exports.
      const fontkit =
        (fontkitModule as { default?: unknown }).default ?? fontkitModule;
      pdf.registerFontkit(
        fontkit as unknown as Parameters<typeof pdf.registerFontkit>[0],
      );
      font = await pdf.embedFont(fontBytes, { subset: false });
    } else {
      font = await pdf.embedFont(StandardFonts.Helvetica);
    }
    page.drawText(dateLabel, {
      x: CLIENT_SIGNATURE_DATE_X_PT * scaleX,
      y: CLIENT_SIGNATURE_DATE_Y_PT * scaleY,
      size: CLIENT_SIGNATURE_DATE_SIZE_PT * scaleY,
      font,
      color: rgb(100 / 255, 116 / 255, 139 / 255),
    });
  }

  return {
    bytes: new Uint8Array(await pdf.save()),
    pageNumber: pageIndex + 1,
  };
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

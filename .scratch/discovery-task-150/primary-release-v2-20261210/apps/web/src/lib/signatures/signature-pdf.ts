import { jsPDF } from "jspdf";

import type { SignatureParty, SignatureSnapshot } from "./signature-model";
import { signaturePriceLabel } from "./signature-model";

export type SignaturePdfParty = SignatureParty & {
  signatureDataUrl?: string | null;
};

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 52;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const ACCENT: readonly [number, number, number] = [232, 117, 43];
const INK: readonly [number, number, number] = [24, 24, 27];
const MUTED: readonly [number, number, number] = [100, 100, 105];
const IMAGE_WIDTH = 220;
const IMAGE_HEIGHT = 64;

/**
 * Builds the executed proposal. Works in Node and in the browser: jsPDF is the
 * only dependency and signature images are supplied as data URLs.
 */
export function buildSignaturePdf(
  snapshot: SignatureSnapshot,
  parties: readonly SignaturePdfParty[] = [],
): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "letter", compress: false });
  let y = MARGIN;

  const ensureSpace = (needed: number) => {
    if (y + needed > PAGE_HEIGHT - MARGIN) {
      doc.addPage();
      y = MARGIN;
    }
  };

  const line = (text: string, size = 11, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...INK);
    const wrapped = doc.splitTextToSize(text, CONTENT_WIDTH) as string[];
    for (const part of wrapped) {
      ensureSpace(size + 6);
      doc.text(part, MARGIN, y);
      y += size + 6;
    }
  };

  doc.setFillColor(...ACCENT);
  doc.rect(MARGIN, y - 15, CONTENT_WIDTH, 3, "F");
  y += 18;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...ACCENT);
  doc.text("SIGN PROPOSAL", MARGIN, y);
  y += 24;

  line(snapshot.projectName || "Project", 23, true);
  y += 4;
  if (snapshot.address) line(snapshot.address, 11);
  line(`Proposal date: ${dateLabel(snapshot.generatedAt)}`, 10);
  line(`Version: ${snapshot.proposalVersion}`, 10);
  line(`Content hash: ${snapshot.contentHash}`, 8);
  y += 14;

  line("Agreement summary", 12, true);
  line(`Concept: ${snapshot.conceptLabel || "Concept"}`, 11);
  if (snapshot.signType) line(`Sign type: ${snapshot.signType}`, 11);
  if (snapshot.dimensions) line(`Dimensions: ${snapshot.dimensions}`, 11);
  y += 12;

  line("Investment", 12, true);
  line(signaturePriceLabel(snapshot.priceCents), 16, true);
  line(
    `${snapshot.depositPercent}% deposit to begin · ${snapshot.balancePercent}% balance before delivery`,
    10,
  );
  y += 12;

  if (snapshot.notes) {
    line("Terms and notes", 12, true);
    line(snapshot.notes, 10);
    y += 12;
  }

  line("Signatures", 12, true);
  y += 4;
  for (const role of ["SELLER", "CLIENT"] as const) {
    const party = parties.find((entry) => entry.role === role);
    const label = role === "SELLER" ? "Seller / Signflow" : "Client";
    const dataUrl = party?.signatureDataUrl;
    const imageHeight = imageHeightFor(doc, dataUrl);
    ensureSpace(30 + imageHeight);

    line(label, 10, true);
    if (dataUrl) {
      const format = imageFormat(dataUrl);
      if (format) {
        try {
          const properties = doc.getImageProperties(dataUrl) as {
            width: number;
            height: number;
          };
          const scale = Math.min(
            IMAGE_WIDTH / properties.width,
            IMAGE_HEIGHT / properties.height,
          );
          const width = Math.max(1, properties.width * scale);
          const height = Math.max(1, properties.height * scale);
          doc.addImage(
            dataUrl,
            format,
            MARGIN,
            y,
            width,
            height,
            undefined,
            "FAST",
          );
          y += height + 10;
        } catch {
          y += 12;
        }
      } else {
        y += 12;
      }
    } else {
      y += 22;
    }
    line(party?.signerName || "Not signed", 10, true);
    line(
      party?.signedAt ? `Signed ${dateLabel(party.signedAt)}` : "Pending signature",
      9,
    );
    y += 10;
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(
      `Signflow · v${snapshot.proposalVersion} · ${snapshot.contentHash.slice(0, 12)}`,
      MARGIN,
      PAGE_HEIGHT - 24,
    );
    doc.text(
      `Page ${page} of ${pageCount}`,
      PAGE_WIDTH - MARGIN,
      PAGE_HEIGHT - 24,
      { align: "right" },
    );
  }
  doc.setPage(pageCount);
  return doc;
}

export function signaturePdfToBytes(
  snapshot: SignatureSnapshot,
  parties: readonly SignaturePdfParty[] = [],
): Uint8Array {
  return new Uint8Array(
    buildSignaturePdf(snapshot, parties).output("arraybuffer"),
  );
}

function imageFormat(dataUrl: string | null | undefined): "PNG" | "JPEG" | null {
  if (!dataUrl) return null;
  if (dataUrl.startsWith("data:image/png;base64,")) return "PNG";
  if (dataUrl.startsWith("data:image/jpeg;base64,")) return "JPEG";
  return null;
}

function imageHeightFor(
  doc: jsPDF,
  dataUrl: string | null | undefined,
): number {
  if (!imageFormat(dataUrl)) return 0;
  try {
    const properties = doc.getImageProperties(dataUrl as string) as {
      width: number;
      height: number;
    };
    const scale = Math.min(
      IMAGE_WIDTH / properties.width,
      IMAGE_HEIGHT / properties.height,
    );
    return Math.min(IMAGE_HEIGHT, Math.max(1, properties.height * scale));
  } catch {
    return IMAGE_HEIGHT;
  }
}

function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString().slice(0, 10);
}

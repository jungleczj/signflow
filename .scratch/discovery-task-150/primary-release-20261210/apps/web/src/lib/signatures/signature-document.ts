import { jsPDF } from "jspdf";
import type {
  ProposalSignatureSnapshot,
  SignaturePartyEvidence,
} from "./signature-snapshot";

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 56;

export function buildSignatureDocument(
  snapshot: ProposalSignatureSnapshot,
  parties: readonly SignaturePartyEvidence[] = [],
): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  let y = MARGIN;

  const line = (text: string, size = 11, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    const wrapped = doc.splitTextToSize(text, PAGE_WIDTH - MARGIN * 2) as string[];
    for (const part of wrapped) {
      if (y > PAGE_HEIGHT - MARGIN - 20) {
        doc.addPage();
        y = MARGIN;
      }
      doc.text(part, MARGIN, y);
      y += size + 6;
    }
  };

  doc.setFillColor(217, 119, 87);
  doc.rect(MARGIN, y - 14, PAGE_WIDTH - MARGIN * 2, 3, "F");
  y += 20;
  line("SIGN PROPOSAL", 12, true);
  line(snapshot.projectName, 24, true);
  y += 6;
  if (snapshot.address) line(snapshot.address, 11);
  line(`Date: ${snapshot.generatedAt.slice(0, 10)}`, 10);
  line(`Content hash: ${snapshot.contentHash}`, 8);
  y += 16;

  line("Selected concept", 12, true);
  line(snapshot.conceptLabel, 11);
  if (snapshot.signType) line(`Sign type: ${snapshot.signType}`, 11);
  if (snapshot.dimensions) line(`Dimensions: ${snapshot.dimensions}`, 11);
  y += 12;

  line("Investment", 12, true);
  line(formatPrice(snapshot.priceCents), 16, true);
  line(
    `${snapshot.depositPercent}% deposit to begin · ${snapshot.balancePercent}% balance before delivery`,
    10,
  );
  y += 12;

  if (snapshot.notes) {
    line("Notes / terms", 12, true);
    line(snapshot.notes, 10);
    y += 12;
  }

  line("Signatures", 12, true);
  for (const role of ["SELLER", "CLIENT"] as const) {
    const party = parties.find((entry) => entry.role === role);
    const label = role === "SELLER" ? "Signflow authorization" : "Client signature";
    if (y > PAGE_HEIGHT - MARGIN - 120) {
      doc.addPage();
      y = MARGIN;
    }
    line(label, 10, true);
    if (party?.signatureDataUrl) {
      try {
        doc.addImage(
          party.signatureDataUrl,
          "PNG",
          MARGIN,
          y,
          200,
          64,
          undefined,
          "FAST",
        );
        y += 72;
      } catch {
        y += 8;
      }
    } else {
      y += 12;
    }
    line(
      `${party?.signerName || "Not signed yet"} · ${party?.signedAt || ""}`,
      9,
    );
    y += 10;
  }

  line("Signflow: support@signflow.app", 8);
  return doc;
}

export function signatureDocumentBytes(
  snapshot: ProposalSignatureSnapshot,
  parties: readonly SignaturePartyEvidence[] = [],
): Uint8Array {
  return new Uint8Array(
    buildSignatureDocument(snapshot, parties).output("arraybuffer"),
  );
}

function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

import { inflateSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

import { stampClientSignatureIntoProposalPdf } from "./proposal-signature-stamp";

const PNG_1X1 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2TpkAAAAASUVORK5CYII=";

function decodedContentStreams(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes).toString("latin1");
  return [...raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)]
    .map((match) => {
      try {
        return inflateSync(Buffer.from(match[1] ?? "", "latin1")).toString(
          "latin1",
        );
      } catch {
        return "";
      }
    })
    .join("\n");
}

describe("stampClientSignatureIntoProposalPdf", () => {
  it("draws the signature on the last proposal page", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    const original = new Uint8Array(await doc.save());

    const stamped = await stampClientSignatureIntoProposalPdf(
      original,
      PNG_1X1,
    );

    expect(stamped.pageNumber).toBe(1);
    expect(stamped.bytes.length).toBeGreaterThan(original.length);
    const reloaded = await PDFDocument.load(stamped.bytes);
    expect(reloaded.getPageCount()).toBe(1);
  });

  it("places the stamped date on the seller-side date baseline", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    const original = new Uint8Array(await doc.save());

    const stamped = await stampClientSignatureIntoProposalPdf(
      original,
      PNG_1X1,
      "2026-12-01T12:00:00.000Z",
    );

    // The seller's `Date ...` line prints with a 208.19pt baseline (measured
    // from the frozen Letter PDF), so the stamped value must use the same Y
    // coordinate in the page content stream instead of landing below the line.
    expect(decodedContentStreams(stamped.bytes)).toContain(
      "1 0 0 1 40 208.19 Tm",
    );
  });

  it("places the signature above the signature rule, not on the caption", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    const original = new Uint8Array(await doc.save());

    const stamped = await stampClientSignatureIntoProposalPdf(
      original,
      PNG_1X1,
    );

    // The frozen Letter PDF pins the signature rule at 258pt from the bottom;
    // the drawn image bottom must sit just above it (262.5pt). A regression to
    // the old 223pt placed the ink on the "Client signature" caption instead.
    expect(decodedContentStreams(stamped.bytes)).toContain(
      "1 0 0 1 45 262.5 cm",
    );
  });

  it("rejects unsupported signature images", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    const original = new Uint8Array(await doc.save());

    await expect(
      stampClientSignatureIntoProposalPdf(original, "data:image/gif;base64,AA"),
    ).rejects.toThrow("SIGNATURE_STAMP_IMAGE_INVALID");
  });
});

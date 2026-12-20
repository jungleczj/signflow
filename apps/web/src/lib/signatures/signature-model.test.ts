import { describe, expect, it } from "vitest";

import {
  signatureDownloadName,
  signatureFileIssue,
  signatureMessage,
  signaturePriceLabel,
  signatureStatusPresentation,
  signatureSubmitIssue,
  SIGNATURE_MAX_BYTES,
} from "./signature-model";

const pngDataUrl = `data:image/png;base64,${Buffer.from("signature").toString("base64")}`;

describe("signatureSubmitIssue", () => {
  it("accepts a signed, consented submission", () => {
    expect(
      signatureSubmitIssue("Jane Doe", true, {
        size: 1024,
        type: "image/png",
      }),
    ).toBeNull();
    expect(signatureSubmitIssue("  Jane Doe  ", true, pngDataUrl)).toBeNull();
  });

  it("rejects missing name, missing consent and missing signature in order", () => {
    expect(signatureSubmitIssue("  ", true, pngDataUrl)).toBe(
      "SIGNER_NAME_REQUIRED",
    );
    expect(signatureSubmitIssue("Jane Doe", false, pngDataUrl)).toBe(
      "CONSENT_REQUIRED",
    );
    expect(signatureSubmitIssue("Jane Doe", true, null)).toBe(
      "SIGNATURE_FILE_REQUIRED",
    );
  });

  it("rejects overlong names", () => {
    expect(signatureSubmitIssue("a".repeat(81), true, pngDataUrl)).toBe(
      "SIGNER_NAME_TOO_LONG",
    );
  });

  it("rejects unsupported and oversized signature files", () => {
    expect(() =>
      signatureSubmitIssue("Jane Doe", true, {
        size: 10,
        type: "application/pdf",
      }),
    ).not.toThrow();
    expect(
      signatureSubmitIssue("Jane Doe", true, {
        size: 10,
        type: "application/pdf",
      }),
    ).toBe("SIGNATURE_FILE_TYPE_INVALID");
    expect(
      signatureSubmitIssue("Jane Doe", true, {
        size: SIGNATURE_MAX_BYTES + 1,
        type: "image/jpeg",
      }),
    ).toBe("SIGNATURE_FILE_TOO_LARGE");
  });

  it("rejects malformed data URLs", () => {
    expect(signatureSubmitIssue("Jane Doe", true, "https://example.com/a.png")).toBe(
      "SIGNATURE_FILE_TYPE_INVALID",
    );
  });

  it("shares file validation with the capture component", () => {
    expect(signatureFileIssue(null)).toBe("SIGNATURE_FILE_REQUIRED");
    expect(signatureFileIssue({ size: 0, type: "image/png" })).toBe(
      "SIGNATURE_FILE_REQUIRED",
    );
    expect(signatureFileIssue({ size: 2048, type: "image/jpeg" })).toBeNull();
  });
});

describe("signatureStatusPresentation", () => {
  it("allows signing only while the seller has signed", () => {
    expect(signatureStatusPresentation("SELLER_SIGNED")).toMatchObject({
      canSign: true,
      blocking: false,
      showSignedPdf: false,
    });
  });

  it("exposes the executed document for completed ceremonies", () => {
    expect(signatureStatusPresentation("COMPLETED")).toMatchObject({
      canSign: false,
      blocking: false,
      showSignedPdf: true,
      tone: "success",
    });
  });

  it("blocks revoked, expired and unknown statuses", () => {
    for (const status of ["REVOKED", "EXPIRED", "CREATED", "nonsense"]) {
      expect(signatureStatusPresentation(status).blocking).toBe(true);
      expect(signatureStatusPresentation(status).canSign).toBe(false);
    }
  });
});

describe("signatureDownloadName", () => {
  it("names original and signed documents safely", () => {
    expect(signatureDownloadName("Aurora Signage", false)).toBe(
      "Aurora-Signage-proposal.pdf",
    );
    expect(signatureDownloadName("Aurora Signage", true)).toBe(
      "Aurora-Signage-signed.pdf",
    );
  });

  it("strips path separators and control characters", () => {
    const name = signatureDownloadName("../../etc/passwd\u0000?x", true);
    expect(name).not.toMatch(/[\/\\:\u0000?]/);
    expect(name.endsWith("-signed.pdf")).toBe(true);
    expect(signatureDownloadName("///", false)).toBe("proposal-proposal.pdf");
  });
});

describe("signature helpers", () => {
  it("distinguishes a price check from PDF generation, authentication and submission", () => {
    expect(signatureMessage("PROPOSAL_SPECIFICATIONS_LOADING")).toContain(
      "loading",
    );
    expect(signatureMessage("PROPOSAL_PRICE_REQUIRED")).toContain("Calculate");
    expect(signatureMessage("PROPOSAL_PRICE_UNAVAILABLE")).not.toContain(
      "Calculate",
    );
    expect(signatureMessage("PROPOSAL_PDF_RENDER_FAILED")).toContain("PDF");
    expect(signatureMessage("PROPOSAL_PDF_TOO_LARGE")).toContain("too large");
    expect(signatureMessage("SIGNATURE_UNAUTHORIZED")).toContain("Sign in");
    expect(signatureMessage("SIGNATURE_CEREMONY_INPUT_INVALID")).toContain(
      "proposal",
    );
  });

  it("formats prices as USD", () => {
    expect(signaturePriceLabel(1234567)).toBe("$12,345.67");
    expect(signaturePriceLabel(Number.NaN)).toBe("$0.00");
  });

  it("maps known error codes and falls back generically", () => {
    expect(signatureMessage("SIGNATURE_EXPIRED")).toContain("expired");
    expect(signatureMessage("SIGNATURE_LINK_EXPIRED")).toContain("expired");
    expect(signatureMessage("SIGNATURE_LINK_REVOKED")).toContain("revoked");
    expect(signatureMessage("SIGNATURE_IMAGE_BLANK")).toContain("signature");
    expect(signatureMessage("NO_SUCH_CODE")).toContain("Something went wrong");
    expect(signatureMessage(null)).toContain("Something went wrong");
  });
});

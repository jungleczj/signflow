/**
 * Shared, dependency-free view of the public signature ceremony.
 * The shapes mirror `GET /api/signatures/[token]` so the public page never
 * needs to import server-only modules.
 */

export type SignatureRole = "SELLER" | "CLIENT";

export type SignatureStatus =
  | "SELLER_SIGNED"
  | "COMPLETED"
  | "REVOKED"
  | "EXPIRED";

export type SignatureSnapshot = Readonly<{
  projectName: string;
  address: string;
  conceptLabel: string;
  signType: string;
  dimensions: string;
  priceCents: number;
  depositPercent: number;
  balancePercent: number;
  notes: string;
  proposalVersion: number;
  generatedAt: string;
  contentHash: string;
}>;

export type SignatureParty = Readonly<{
  role: SignatureRole;
  signerName: string;
  signedAt: string | null;
}>;

export type SignatureCeremony = Readonly<{
  ceremonyId: string;
  status: SignatureStatus;
  snapshot: SignatureSnapshot;
  parties: readonly SignatureParty[];
  expiresAt: string;
  hasSignedPdf: boolean;
}>;

export type SignatureSubmitIssue =
  | "SIGNER_NAME_REQUIRED"
  | "SIGNER_NAME_TOO_LONG"
  | "CONSENT_REQUIRED"
  | "SIGNATURE_FILE_REQUIRED"
  | "SIGNATURE_FILE_TOO_LARGE"
  | "SIGNATURE_FILE_TYPE_INVALID";

export type SignatureStatusTone = "neutral" | "success" | "warning" | "danger";

export type SignatureStatusPresentation = Readonly<{
  label: string;
  description: string;
  tone: SignatureStatusTone;
  canSign: boolean;
  showSignedPdf: boolean;
  blocking: boolean;
}>;

export const SIGNATURE_NAME_MAX_LENGTH = 80;
export const SIGNATURE_MAX_BYTES = 2 * 1024 * 1024;

const SUPPORTED_MIME = new Set(["image/png", "image/jpeg"]);
const SIGNATURE_DATA_URL =
  /^data:image\/(?:png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;

/** Duck-typed so the same check works for browser File objects and tests. */
export function signatureFileIssue(
  file: Readonly<{ size: number; type: string }> | null | undefined,
): SignatureSubmitIssue | null {
  if (!file || file.size <= 0) return "SIGNATURE_FILE_REQUIRED";
  if (file.size > SIGNATURE_MAX_BYTES) return "SIGNATURE_FILE_TOO_LARGE";
  if (!SUPPORTED_MIME.has(file.type)) return "SIGNATURE_FILE_TYPE_INVALID";
  return null;
}

export function signatureSubmitIssue(
  signerName: string,
  consent: boolean,
  signature:
    | string
    | Readonly<{ size: number; type: string }>
    | null
    | undefined,
): SignatureSubmitIssue | null {
  const name = signerName.trim();
  if (!name) return "SIGNER_NAME_REQUIRED";
  if (name.length > SIGNATURE_NAME_MAX_LENGTH) return "SIGNER_NAME_TOO_LONG";
  if (!consent) return "CONSENT_REQUIRED";
  if (!signature) return "SIGNATURE_FILE_REQUIRED";
  if (typeof signature !== "string") return signatureFileIssue(signature);

  const match = SIGNATURE_DATA_URL.exec(signature);
  if (!match) return "SIGNATURE_FILE_TYPE_INVALID";
  const encoded = match[1];
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  const bytes = Math.floor((encoded.length * 3) / 4) - padding;
  if (bytes > SIGNATURE_MAX_BYTES) return "SIGNATURE_FILE_TOO_LARGE";
  return null;
}

export function signatureStatusPresentation(
  status: string,
): SignatureStatusPresentation {
  switch (status) {
    case "SELLER_SIGNED":
      return {
        label: "Ready for your signature",
        description:
          "The seller has signed. Review the proposal and add your signature to complete it.",
        tone: "neutral",
        canSign: true,
        showSignedPdf: false,
        blocking: false,
      };
    case "COMPLETED":
      return {
        label: "Fully executed",
        description:
          "Both parties have signed. The executed proposal is ready to download.",
        tone: "success",
        canSign: false,
        showSignedPdf: true,
        blocking: false,
      };
    case "REVOKED":
      return {
        label: "Signing link revoked",
        description:
          "The sender revoked this signing link. Contact them for a new one.",
        tone: "danger",
        canSign: false,
        showSignedPdf: false,
        blocking: true,
      };
    case "EXPIRED":
      return {
        label: "Signing link expired",
        description:
          "This signing link is no longer valid. Contact the sender for a new one.",
        tone: "warning",
        canSign: false,
        showSignedPdf: false,
        blocking: true,
      };
    default:
      return {
        label: "Signing unavailable",
        description:
          "We couldn't determine the status of this signing link. Please reload or contact the sender.",
        tone: "danger",
        canSign: false,
        showSignedPdf: false,
        blocking: true,
      };
  }
}

export function signatureDownloadName(
  projectName: string,
  signed: boolean,
): string {
  const safe = projectName
    .normalize("NFKD")
    .replace(/[\u0000-\u001f\u007f-\u009f/\\:*?"<>|]/g, "-")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72)
    .replace(/-+$/g, "");
  return `${safe || "proposal"}-${signed ? "signed" : "proposal"}.pdf`;
}

export function signaturePriceLabel(priceCents: number): string {
  const amount = Number.isFinite(priceCents)
    ? Math.max(0, Math.floor(priceCents))
    : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount / 100);
}

const MESSAGES: Readonly<Record<string, string>> = {
  SIGNATURE_NOT_FOUND: "This signing link is invalid or no longer available.",
  SIGNATURE_TOKEN_INVALID:
    "This signing link is invalid or no longer available.",
  SIGNATURE_LINK_INVALID:
    "This signing link is invalid or no longer available.",
  SIGNATURE_EXPIRED: "This signing link has expired.",
  SIGNATURE_LINK_EXPIRED: "This signing link has expired.",
  SIGNATURE_REVOKED: "This signing link was revoked by the sender.",
  SIGNATURE_LINK_REVOKED: "This signing link was revoked by the sender.",
  SIGNATURE_ALREADY_SIGNED: "This proposal has already been signed.",
  SIGNATURE_CEREMONY_NOT_OPEN: "This proposal is not open for signing anymore.",
  SIGNATURE_NOT_COMPLETED: "The executed proposal is not available yet.",
  SIGNATURE_SUBMIT_CONFLICT:
    "This proposal changed while you were signing. Reload the page and try again.",
  SIGNATURE_CONFLICT:
    "This proposal changed while you were signing. Reload the page and try again.",
  SIGNATURE_BODY_INVALID: "The submission could not be read. Please try again.",
  SIGNATURE_SERVICE_UNAVAILABLE:
    "Signing is temporarily unavailable. Please try again shortly.",
  SIGNATURE_LOAD_FAILED: "We couldn't load this signing request.",
  SIGNATURE_SUBMIT_FAILED:
    "We couldn't submit your signature. Please try again.",
  SIGNATURE_FILE_INVALID: "Use a PNG or JPEG signature image.",
  SIGNATURE_CONSENT_REQUIRED: "Please agree before signing.",
  SIGNATURE_IMAGE_BLANK:
    "We couldn't see a signature in that image. Try again.",
  SIGNER_NAME_REQUIRED: "Enter your name before signing.",
  SIGNER_NAME_TOO_LONG: `Keep your name under ${SIGNATURE_NAME_MAX_LENGTH} characters.`,
  CONSENT_REQUIRED: "Please agree before signing.",
  SIGNATURE_FILE_REQUIRED: "Add your signature before submitting.",
  SIGNATURE_FILE_TOO_LARGE: "Signature images must be 2 MB or smaller.",
  SIGNATURE_FILE_TYPE_INVALID: "Use a PNG or JPEG signature image.",
  PROPOSAL_SPECIFICATIONS_LOADING:
    "The proposal is still loading. Wait a moment and submit again.",
  PROPOSAL_PRICE_REQUIRED:
    "Go back to Mockup and click Calculate under Price estimate. Then reopen the proposal to sign.",
  PROPOSAL_PRICE_UNAVAILABLE:
    "We couldn't verify the saved price. Reload the proposal and try again.",
  PROPOSAL_PDF_UNAUTHORIZED: "Sign in again to prepare the proposal PDF.",
  PROPOSAL_PDF_RENDER_FAILED:
    "We couldn't generate the proposal PDF. Please try again shortly.",
  PROPOSAL_PDF_TOO_LARGE:
    "The proposal is too large to upload. Reduce the image sizes and try again.",
  PROPOSAL_PDF_INPUT_INVALID:
    "We couldn't read the proposal for PDF generation. Reload the proposal and try again.",
  PROPOSAL_SAVE_REQUIRED:
    "Save the proposal before signing. Click Save proposal and try again.",
  SIGNATURE_UNAUTHORIZED: "Sign in again to submit your signature.",
  SIGNATURE_CEREMONY_INPUT_INVALID:
    "We couldn't verify the proposal details. Reload the proposal and try again.",
  SIGNATURE_INVALID:
    "We couldn't verify your signature. Check the proposal and try again.",
  SIGNATURE_REQUEST_FAILED:
    "We couldn't confirm your submission. Check the signing status before trying again.",
  SIGNATURE_LINK_MISSING:
    "We couldn't retrieve the signing link. Check the signing status before trying again.",
  PROPOSAL_PDF_MISSING:
    "We couldn't capture the proposal PDF. Please try again.",
  SIGNATURE_PDF_INVALID:
    "The proposal PDF could not be saved. Please try again.",
};

export function signatureMessage(code: string | null | undefined): string {
  return code && Object.hasOwn(MESSAGES, code)
    ? MESSAGES[code]
    : "Something went wrong. Please try again.";
}

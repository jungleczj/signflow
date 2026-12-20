import { buildProposalPrintHtml } from "../../../../src/lib/proposal-pdf/print-payload";

/**
 * Freeze the currently rendered Proposal pages through the server-side print
 * engine. Signing needs PDF bytes, so it cannot use the Export PDF dialog.
 */
export async function captureProposalPdf(
  root: HTMLElement,
): Promise<ArrayBuffer> {
  const html = await buildProposalPrintHtml(root).catch((error) => {
    if (
      error instanceof Error &&
      error.message === "PROPOSAL_SPECIFICATIONS_LOADING"
    )
      throw error;
    throw new Error("PROPOSAL_PDF_MISSING");
  });
  const response = await fetch("/api/proposal-pdf/print", {
    body: JSON.stringify({ html }),
    cache: "no-store",
    headers: { "content-type": "application/json" },
    method: "POST",
  }).catch(() => {
    throw new Error("PROPOSAL_PDF_RENDER_FAILED");
  });
  if (response.status === 413) throw new Error("PROPOSAL_PDF_TOO_LARGE");
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as {
      code?: string;
    } | null;
    throw new Error(payload?.code ?? "PROPOSAL_PDF_RENDER_FAILED");
  }
  const bytes = await response.arrayBuffer();
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") {
    throw new Error("PROPOSAL_PDF_RENDER_FAILED");
  }
  return bytes;
}
